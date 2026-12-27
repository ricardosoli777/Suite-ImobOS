import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const state = vi.hoisted(() => ({ prisma: {} as any, run: {} as any, contact: {} as any, visited: [] as string[], sends: [] as string[] }));
vi.mock("@dmflow/db", async original => ({ ...await original<typeof import("@dmflow/db")>(), getPrisma: () => state.prisma }));
vi.mock("../worker/src/lib/queue", () => ({ flowResumeQueue: { add: vi.fn() } }));
vi.mock("../worker/src/env", () => ({ env: { PUBLIC_API_URL: "https://qa.example.com" } }));
vi.mock("../worker/src/services/safe-webhook", () => ({ postWebhook: vi.fn(async () => ({ status: 200, body: '{"result":"ok"}' })) }));
vi.mock("../worker/src/services/instagram", () => ({
  checkSendRateLimit: async () => ({ allowed: true }), interpolate: (text: string) => text,
  sendDirectMessage: async () => { state.sends.push("message"); return true; },
  sendButtonsMessage: async () => { state.sends.push("buttons"); return true; },
  sendStoredMedia: async (_a: any, _c: any, kind: string) => { state.sends.push(kind); return true; },
  sendMediaMessage: vi.fn(), sendPrivateReply: vi.fn(),
}));
import { advanceFlowRun } from "../worker/src/engine/executor";
import { flowResumeQueue } from "../worker/src/lib/queue";
import { postWebhook } from "../worker/src/services/safe-webhook";
import { flowDefinitionSchema } from "../backend/src/lib/flow-validation";
import { nodeHandlers } from "../worker/src/engine/node-handlers";
const definition = JSON.parse(readFileSync("artifacts/qa/all-nodes-flow.json", "utf8"));
beforeEach(() => {
  vi.clearAllMocks(); state.visited = []; state.sends = [];
  state.contact = { id: "qa-contact", tags: [], attributes: {}, instagramAccount: { id: "qa-account", workspaceId: "qa-workspace" } };
  state.run = { id: "qa-run", currentNode: definition.start, context: {}, status: "running", contact: state.contact, flow: { state: "ready", definition } };
  Object.assign(state.prisma, {
    flowRun: { findUniqueOrThrow: async () => state.run, update: async ({ data }: any) => Object.assign(state.run, data) },
    contact: { findUniqueOrThrow: async () => state.contact, update: async ({ data }: any) => Object.assign(state.contact, data) },
    flowStep: { upsert: async ({ create }: any) => { state.visited.push(create.nodeId); return { id: create.nodeId }; }, update: vi.fn() },
    message: { create: vi.fn() },
  });
});
it("fixture valida cobre todos os tipos de handler", () => {
  expect(flowDefinitionSchema.safeParse(definition).success).toBe(true);
  expect([...new Set(definition.nodes.map((n: any) => n.type))].sort()).toEqual(Object.keys(nodeHandlers).sort());
});
it("executa todos os blocos reais com pausas, captura, persistencia e mapeamento", async () => {
  await advanceFlowRun("qa-run");
  expect(state.run.status).toBe("waiting"); expect(state.run.currentNode).toBe("buttons");
  // O evento de clique seleciona o destino; assinatura/postback sao cobertos na suite resolve-event.
  state.run.currentNode = "image";
  await advanceFlowRun("qa-run");
  expect(state.run.status).toBe("scheduled"); expect(state.run.currentNode).toBe("capture");
  expect(flowResumeQueue.add).toHaveBeenCalledWith("resume", { flowRunId: "qa-run" }, { delay: 1000 });
  await advanceFlowRun("qa-run");
  expect(state.run.status).toBe("waiting");
  await advanceFlowRun("qa-run", { capturedText: "qa@example.com" });
  expect(state.run.status).toBe("done"); expect(state.run.currentNode).toBe("end");
  expect(state.contact.attributes).toEqual({ email: "qa@example.com", auditResult: "ok" });
  expect(state.contact.tags).toEqual(["QA"]);
  expect(state.run.context.selectedRoutes).toEqual({ router: "qa" });
  expect(new Set(state.visited)).toEqual(new Set(definition.nodes.filter((n: any) => n.id !== "failure").map((n: any) => n.id)));
  expect(state.sends).toEqual(["message", "buttons", "image", "audio", "video", "message"]);
});
it("webhook rejeitado percorre o destino de erro", async () => {
  vi.mocked(postWebhook).mockResolvedValueOnce({ status: 503, body: "" });
  state.run.currentNode = "webhook";
  await advanceFlowRun("qa-run");
  expect(state.run.currentNode).toBe("failure"); expect(state.run.status).toBe("done");
  expect(state.contact.attributes).toEqual({});
});
