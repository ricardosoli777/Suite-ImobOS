import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ trigger: vi.fn(), flow: vi.fn(), account: vi.fn(), accounts: vi.fn(), connection: vi.fn(), queue: vi.fn(), zernio: vi.fn(), enqueue: vi.fn(), update: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: {
  postTrigger: { findUnique: mocks.trigger, update: mocks.update }, flow: { findUnique: mocks.flow },
  instagramAccount: { findMany: mocks.accounts }, zernioConnection: { findUnique: mocks.connection },
} }));
vi.mock("@dmflow/db", () => ({ getInstagramAccount: mocks.account }));
vi.mock("../../lib/queue", () => ({ instagramEventsQueue: { add: mocks.enqueue } }));
vi.mock("../../lib/queue-health", () => ({ checkEventQueue: mocks.queue }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: mocks.zernio }));
vi.mock("../instagram-accounts", () => ({ checkInstagramConnection: vi.fn() }));
import { triggerRoutes } from "../triggers";

const trigger = { id: "trigger-1", workspaceId: "workspace-1", instagramAccountId: "ig-1", flowId: "flow-1", active: true, type: "dm_keyword", keyword: "TESTE731", postId: null };
const definition = { start: "hello", nodes: [{ id: "hello", type: "message", text: "Teste OK", next: "end" }, { id: "end", type: "end" }] };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.trigger.mockResolvedValue(trigger);
  mocks.flow.mockResolvedValue({ workspaceId: "workspace-1", definition });
  mocks.account.mockResolvedValue({ id: "ig-1", workspaceId: "workspace-1" });
  mocks.accounts.mockResolvedValue([{ id: "ig-1" }]);
  mocks.connection.mockResolvedValue({ id: "link-1", accountId: "zernio-1" });
  mocks.queue.mockResolvedValue({ connected: true, workerCount: 1, counts: {} });
  mocks.zernio.mockResolvedValue({ connected: true });
});

async function check(role = "OWNER") {
  const app = Fastify();
  app.addHook("preHandler", async (req) => { req.workspaceId = "workspace-1"; req.role = role as any; });
  await app.register(triggerRoutes);
  try { return await app.inject({ method: "POST", url: "/triggers/trigger-1/check", payload: {} }); }
  finally { await app.close(); }
}

describe("automation diagnostics", () => {
  it("checks Zernio, flow and worker without fabricating an incoming message", async () => {
    const res = await check();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, deliveryVerified: false, checks: expect.arrayContaining([expect.objectContaining({ id: "connection", ok: true })]) });
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });
  it("shows an invalid remote webhook as a failure", async () => {
    mocks.zernio.mockResolvedValue({ connected: false, error: "Webhook desativado" });
    expect((await check()).json()).toMatchObject({ ok: false, checks: expect.arrayContaining([expect.objectContaining({ id: "connection", ok: false, detail: "Webhook desativado" })]) });
  });
  it("detects missing workers even with an empty queue", async () => {
    mocks.queue.mockResolvedValue({ connected: true, workerCount: 0, counts: {} });
    expect((await check()).json()).toMatchObject({ ok: false, checks: expect.arrayContaining([expect.objectContaining({ id: "worker", ok: false })]) });
  });
  it("reports paused automations and a flow that ends without sending", async () => {
    mocks.trigger.mockResolvedValue({ ...trigger, active: false });
    mocks.flow.mockResolvedValue({ workspaceId: "workspace-1", definition: { start: "end", nodes: [{ id: "end", type: "end" }] } });
    expect((await check()).json().checks).toEqual(expect.arrayContaining([expect.objectContaining({ id: "active", ok: false }), expect.objectContaining({ id: "flow", ok: false })]));
  });
  it("rejects broken flow references", async () => {
    mocks.flow.mockResolvedValue({ workspaceId: "workspace-1", definition: { ...definition, start: "missing" } });
    expect((await check()).json().ok).toBe(false);
  });
  it("detects an incompatible first response for Zernio comments", async () => {
    mocks.trigger.mockResolvedValue({ ...trigger, type: "comment", postId: "post-1" });
    mocks.flow.mockResolvedValue({ workspaceId: "workspace-1", definition: { ...definition, nodes: [{ id: "hello", type: "buttons" }] } });
    expect((await check()).json().checks).toContainEqual(expect.objectContaining({ id: "comment-flow", ok: false }));
  });
  it("does not inspect another workspace's automation", async () => {
    mocks.trigger.mockResolvedValue({ ...trigger, workspaceId: "other" });
    expect((await check()).statusCode).toBe(404);
    expect(mocks.zernio).not.toHaveBeenCalled();
  });
  it("denies members administrative diagnostics", async () => {
    expect((await check("MEMBER")).statusCode).toBe(403);
    expect(mocks.trigger).not.toHaveBeenCalled();
  });
});


describe("edi??o de palavra-chave", () => {
 async function patch(keyword: string | null, role = "OWNER") {
  const app = Fastify();
  app.addHook("preHandler", async req => { req.workspaceId = "workspace-1"; req.role = role as any; });
  await app.register(triggerRoutes);
  try { return await app.inject({ method: "PATCH", url: "/triggers/trigger-1", payload: { keyword } }); }
  finally { await app.close(); }
 }
 it.each(["comment", "dm_keyword"])("salva palavra-chave para %s sem enviar mensagens", async type => {
  mocks.trigger.mockResolvedValue({ ...trigger, type });
  mocks.update.mockImplementation(async ({data}) => ({ ...trigger, type, ...data }));
  const result = await patch("ORCAMENTO");
  expect(result.statusCode).toBe(200);
  expect(result.json().keyword).toBe("ORCAMENTO");
  expect(mocks.update).toHaveBeenCalledWith({where:{id:"trigger-1"},data:{keyword:"ORCAMENTO"}});
  expect(mocks.enqueue).not.toHaveBeenCalled();
 });
 it.each([null, "", "   "])("recusa DM sem palavra-chave: %s", async keyword => {
  expect((await patch(keyword)).statusCode).toBe(422);
  expect(mocks.update).not.toHaveBeenCalled();
 });
 it("permite remover filtro de coment?rio", async () => {
  mocks.trigger.mockResolvedValue({ ...trigger, type: "comment" });
  mocks.update.mockResolvedValue({ ...trigger, type: "comment", keyword: null });
  expect((await patch(null)).statusCode).toBe(200);
 });
 it("impede editar gatilho de outro workspace", async () => {
  mocks.trigger.mockResolvedValue({ ...trigger, workspaceId:"outro" });
  expect((await patch("QUERO")).statusCode).toBe(404);
  expect(mocks.update).not.toHaveBeenCalled();
 });
});


it("draft nao permite ativar gatilho", async () => {
 mocks.flow.mockResolvedValue({ workspaceId: "workspace-1", state: "draft", definition });
 const app = Fastify();
 app.addHook("preHandler", async req => { req.workspaceId = "workspace-1"; req.role = "OWNER"; });
 await app.register(triggerRoutes);
 try { expect((await app.inject({ method: "PATCH", url: "/triggers/trigger-1", payload: { active: true } })).statusCode).toBe(422); expect(mocks.update).not.toHaveBeenCalled(); }
 finally { await app.close(); }
});
