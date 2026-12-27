import { createHmac } from "node:crypto";
import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Só as fronteiras externas (Postgres, Redis/BullMQ e HTTP Zernio) são
// substituídas. Webhook, assinatura, parser, resolver, engine e envio são reais.
const state = vi.hoisted(() => ({
  prisma: {} as any,
  processors: new Map<string, (job: any) => Promise<void>>(),
  jobs: [] as any[],
}));
vi.mock("@dmflow/db", async (importOriginal) => ({
  ...await importOriginal<typeof import("@dmflow/db")>(), getPrisma: () => state.prisma, getLockPrisma: () => state.prisma,
}));
vi.mock("../backend/src/lib/queue", () => ({ instagramEventsQueue: {
  add: async (_: string, data: unknown) => { state.jobs.push(data); },
} }));
vi.mock("../worker/src/lib/queue", () => ({
  connection: { incr: async () => 1, expire: async () => 1 }, flowResumeQueue: { add: vi.fn() },
}));
vi.mock("../worker/src/env", () => ({ env: { ZERNIO_API_KEY: "test-environment-key", PUBLIC_API_URL: "https://api.example.com" } }));
vi.mock("bullmq", () => ({ Worker: class {
  constructor(name: string, processor: (job: any) => Promise<void>) { state.processors.set(name, processor); }
  on() { return this; }
} }));

const account = { id: "ig-1", workspaceId: "workspace-1", igUserId: "own-ig", pageAccessToken: "", graphApiVersion: "v21.0" };
const link = { id: "link-1", accountId: "remote-1", instagramAccountId: "ig-1", workspaceId: "workspace-1", keySlot: "primary", webhookSecret: "test-secret", instagramAccount: account };
let events: any[];
let messages: any[];
let runs: any[];
let contacts: any[];
let trigger: any;
let definition: any;
let request: ReturnType<typeof vi.fn>;
const previousEncryptionKey = process.env.META_CREDENTIALS_ENCRYPTION_KEY;

beforeEach(async () => {
  state.jobs.length = 0;
  events = []; messages = []; runs = []; contacts = [];
  process.env.META_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
  trigger = { id: "trigger-1", flowId: "flow-1", type: "dm_keyword", keyword: "TESTE731", active: true, hitCount: 0 };
  definition = { start: "hello", nodes: [{ id: "hello", type: "message", text: "Teste OK", next: "end" }, { id: "end", type: "end" }] };
  Object.assign(state.prisma, {
    $transaction: async (work: any) => work({ $executeRaw: async () => 0, $queryRaw: async () => [] }),
    flowStep: { upsert: async () => ({ id: "step-1" }), update: async () => ({}) },
    zernioConnection: { findUnique: async () => link },
    zernioApiKey: { findUnique: async () => null },
    rawEvent: {
      findUnique: async ({ where }: any) => events.find((event) => event.dedupeKey === where.dedupeKey) ?? null,
      findUniqueOrThrow: async ({ where }: any) => events.find((event) => event.id === where.id || event.dedupeKey === where.dedupeKey),
      create: async ({ data }: any) => { const event = { ...data, id: `raw-${events.length}`, processed: false }; events.push(event); return event; },
      update: async ({ where, data }: any) => Object.assign(events.find((event) => event.id === where.id), data),
    },
    contact: {
      update: async ({ where, data }: any) => Object.assign(contacts.find(c => c.id === where.id), data),
      findUniqueOrThrow: async ({ where }: any) => ({ ...contacts.find((c) => c.id === where.id), instagramAccount: account }),
      upsert: async ({ create, update }: any) => {
        const existing = contacts.find((item) => item.igsid === create.igsid);
        if (existing) return Object.assign(existing, Object.fromEntries(Object.entries(update).filter(([, value]) => value !== undefined)));
        const contact = { id: `contact-${contacts.length}`, tags: [], attributes: {}, ...create }; contacts.push(contact); return contact;
      },
    },
    message: { create: async ({ data }: any) => { messages.push(data); return data; } },
    postTrigger: {
      findMany: async ({ where }: any) => (typeof where.type === "string" ? trigger.type === where.type : where.type.in.includes(trigger.type)) && trigger.active ? [trigger] : [],
      update: async () => { trigger.hitCount++; return trigger; },
    },
    flow: { findUniqueOrThrow: async () => ({ id: "flow-1", definition }) },
    flowRun: {
      findFirst: async ({ where }: any) => runs.find((run) => run.contactId === where.contactId && run.status === where.status) ?? null,
      create: async ({ data }: any) => { const run = { id: `run-${runs.length}`, ...data }; runs.push(run); return run; },
      findUniqueOrThrow: async ({ where }: any) => ({
        ...runs.find((run) => run.id === where.id), flow: { definition }, contact: { ...contacts[0], instagramAccount: account },
      }),
      update: async ({ where, data }: any) => Object.assign(runs.find((run) => run.id === where.id), data),
    },
  });
  request = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", request);
  await import("../worker/src/index");
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (previousEncryptionKey === undefined) delete process.env.META_CREDENTIALS_ENCRYPTION_KEY;
  else process.env.META_CREDENTIALS_ENCRYPTION_KEY = previousEncryptionKey;
});

async function receive(payload: unknown, signatureOverride?: string) {
  const { webhookRoutes } = await import("../backend/src/routes/webhooks");
  const app = Fastify();
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
    (req as any).rawBody = body; done(null, JSON.parse(body.toString()));
  });
  await app.register(webhookRoutes);
  const body = JSON.stringify(payload);
  try {
    return await app.inject({ method: "POST", url: "/webhooks/zernio/link-1", headers: {
      "content-type": "application/json", "x-zernio-signature": signatureOverride ?? createHmac("sha256", "test-secret").update(body).digest("hex"),
    }, payload: body });
  } finally { await app.close(); }
}
async function drain() {
  while (state.jobs.length) await state.processors.get("instagram-events")!({ data: state.jobs.shift() });
}
const dm = (id = "event-1") => ({ id, event: "message.received", account: { accountId: "remote-1", platform: "instagram" },
  conversation: { id: "conversation-1" }, message: { platform: "instagram", direction: "incoming", text: "TESTE731", sender: { id: "sender-1", name: "Pessoa teste" } } });

describe("Zernio signed webhook to outgoing request", () => {
  it("responde DM livre usando a última mensagem em um router, sem palavra-chave", async () => {
    trigger.type = "dm_default"; trigger.keyword = null;
    definition = { start: "route", nodes: [
      { id: "route", type: "router", routes: [{ id: "delivery", name: "Prazo", mode: "or", conditions: [{ field: "last_message", dataType: "text", operator: "contains", value: "prazo" }], next: "answer" }], defaultNext: "other" },
      { id: "answer", type: "message", text: "Qual produto você quer receber?", next: "end" },
      { id: "other", type: "message", text: "Como posso ajudar?", next: "end" },
      { id: "end", type: "end" },
    ] };
    const event = dm(); event.message.text = "Qual é o prazo?";
    expect((await receive(event)).statusCode).toBe(200); await drain();
    expect(contacts[0].attributes.last_message).toBe("Qual é o prazo?");
    expect(messages).toContainEqual(expect.objectContaining({ direction: "outbound", content: "Qual produto você quer receber?" }));
    expect(runs[0].status).toBe("done");
  });
  it("executes a DM automation and deduplicates a repeated webhook", async () => {
    expect((await receive(dm())).statusCode).toBe(200);
    await drain();
    expect(events[0].processed).toBe(true);
    expect(trigger.hitCount).toBe(1);
    expect(runs[0].status).toBe("done");
    expect(request).toHaveBeenCalledWith("https://zernio.com/api/v1/inbox/conversations/conversation-1/messages", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer test-environment-key" }), body: JSON.stringify({ accountId: "remote-1", message: "Teste OK" }),
    }));
    expect(messages.map((message) => message.direction)).toEqual(["inbound", "outbound"]);
    await receive(dm()); await drain();
    expect(request).toHaveBeenCalledOnce();
    expect(events).toHaveLength(1);
  });

  it("sends a private reply to a comment, then resumes only after a real DM event", async () => {
    trigger.type = "comment"; trigger.postId = "post-1";
    definition = { start: "hello", nodes: [{ id: "hello", type: "message", text: "Primeira", next: "second" }, { id: "second", type: "message", text: "Segunda", next: "end" }, { id: "end", type: "end" }] };
    await receive({ id: "comment-event", event: "comment.received", account: { accountId: "remote-1", platform: "instagram" },
      comment: { id: "comment-1", platform: "instagram", platformPostId: "post-1", text: "TESTE731", author: { id: "sender-1", name: "Pessoa teste" } } });
    await drain();
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][0]).toContain("/inbox/comments/post-1/comment-1/private-reply");
    expect(runs[0]).toMatchObject({ status: "waiting", currentNode: "second" });
    // Editar a automação não troca a versão da conversa já iniciada.
    definition = { ...definition, nodes: definition.nodes.map((node: any) => node.id === "second" ? { ...node, text: "Texto editado posteriormente" } : node) };
    await receive(dm("response-event")); await drain();
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.parse(request.mock.calls[1][1].body).message).toBe("Segunda");
    expect(runs[0].status).toBe("done");
  });

  it("rejects forged signatures before creating an event", async () => {
    expect((await receive(dm(), "invalid")).statusCode).toBe(401);
    expect(events).toHaveLength(0);
    expect(state.jobs).toHaveLength(0);
  });

  it("rejects an event for another connected account", async () => {
    expect((await receive({ ...dm(), account: { accountId: "other" } })).statusCode).toBe(400);
    expect(events).toHaveLength(0);
  });

  it("records a provider rejection without claiming a delivered message", async () => {
    request.mockResolvedValue(new Response("unavailable", { status: 503 }));
    await receive(dm());
    await expect(drain()).rejects.toThrow("503");
    expect(events[0].processed).toBe(false);
    expect(messages).toContainEqual(expect.objectContaining({ direction: "outbound", status: "failed" }));
    expect(messages.some((message) => message.direction === "outbound" && message.status === "ok")).toBe(false);
    expect(events[0].dispatchState).toBe("uncertain");
    await expect(state.processors.get("instagram-events")!({ data: { eventId: events[0].id } })).rejects.toThrow("incerto");
    expect(request).toHaveBeenCalledTimes(1);
    expect(runs).toHaveLength(1);
  });
});
