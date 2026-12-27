import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ list: vi.fn(), find: vi.fn(), update: vi.fn(), runs: vi.fn(), messages: vi.fn(), enqueue: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: { contact: { findMany: mocks.list, findFirst: mocks.find, update: mocks.update }, flowRun: { findMany: mocks.runs }, message: { findMany: mocks.messages } } }));
vi.mock("../../lib/queue", () => ({ flowResumeQueue: { add: mocks.enqueue } }));
vi.mock("../../lib/auth", () => ({ requireRole: () => async (req: any, reply: any) => { if (req.headers["x-test-role"] === "MEMBER") return reply.status(403).send({ error: "forbidden" }); } }));
import { contactRoutes } from "../contacts";
beforeEach(() => { vi.clearAllMocks(); mocks.list.mockResolvedValue([]); mocks.find.mockResolvedValue({ id: "c1", workspaceId: "w1" }); mocks.update.mockResolvedValue({}); mocks.runs.mockResolvedValue([]); mocks.messages.mockResolvedValue([]); });
async function app() { const server = Fastify(); server.addHook("preHandler", async (req) => { req.workspaceId = "w1"; }); await server.register(contactRoutes); return server; }
describe("contatos e controle humano", () => {
  it("exporta todos os lotes com filtros e protege células CSV", async () => {
    const contact = { id: "c1", name: '=HYPERLINK("x")', username: "ana", igsid: "123", tags: ["vip"], instagramAccountId: "ig1", createdAt: new Date("2026-11-04T00:00:00Z"), attributes: { email: "ana@example.com", telefone: "+5511999999999", interesse: "a;b\nc" } };
    mocks.list.mockResolvedValueOnce(Array.from({ length: 500 }, (_, i) => ({ ...contact, id: `c${i}` }))).mockResolvedValueOnce([{ ...contact, id: "last" }]);
    const server = await app(); try {
      const response = await server.inject("/contacts/export?search=ana&tag=vip&accountId=ig1&page=3&limit=1");
      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("text/csv");
      expect(response.body).toContain('"ana@example.com"');
      expect(response.body).toContain('"\'+5511999999999"');
      expect(response.body).toContain('"\'=HYPERLINK(""x"")"');
      expect(response.body).toContain('"last"');
      expect(mocks.list).toHaveBeenCalledTimes(2);
      expect(mocks.list).toHaveBeenNthCalledWith(1, expect.objectContaining({ take: 500, where: expect.objectContaining({ workspaceId: "w1", instagramAccountId: "ig1", tags: { has: "vip" } }) }));
      expect(mocks.list).toHaveBeenNthCalledWith(2, expect.objectContaining({ cursor: { id: "c499" }, skip: 1 }));
    } finally { await server.close(); }
  });
  it("exporta cabeçalho mesmo sem contatos", async () => {
    const server = await app(); try {
      const response = await server.inject("/contacts/export");
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("Dados capturados (JSON)");
      expect(mocks.list).toHaveBeenCalledTimes(1);
    } finally { await server.close(); }
  });
  it("pagina e filtra contatos sempre no workspace autenticado", async () => {
    const server = await app(); try {
      expect((await server.inject("/contacts?page=3&limit=25&search=ana&tag=vip&accountId=ig1")).statusCode).toBe(200);
      expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ skip: 50, take: 25, where: expect.objectContaining({ workspaceId: "w1", instagramAccountId: "ig1", tags: { has: "vip" }, OR: expect.any(Array) }) }));
    } finally { await server.close(); }
  });
  it("assumir conversa pausa sem enfileirar mensagens", async () => {
    const server = await app(); try {
      expect((await server.inject({ method: "POST", url: "/contacts/c1/automation", payload: { paused: true } })).statusCode).toBe(200);
      expect(mocks.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { automationPaused: true } });
      expect(mocks.enqueue).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("devolução explícita agenda somente execuções pausadas", async () => {
    mocks.runs.mockResolvedValue([{ id: "r1", updatedAt: new Date(1000) }]);
    const server = await app(); try {
      await server.inject({ method: "POST", url: "/contacts/c1/automation", payload: { paused: false } });
      expect(mocks.runs).toHaveBeenCalledWith({ where: { contactId: "c1", status: "paused" } });
      expect(mocks.enqueue).toHaveBeenCalledWith("resume", { flowRunId: "r1" }, { jobId: "human-resume-r1-1000" });
    } finally { await server.close(); }
  });
  it("membro não pode assumir conversa", async () => {
    const server = await app(); try {
      expect((await server.inject({ method: "POST", url: "/contacts/c1/automation", headers: { "x-test-role": "MEMBER" }, payload: { paused: true } })).statusCode).toBe(403);
      expect(mocks.update).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("histórico de contato fora do workspace não é exposto", async () => {
    mocks.find.mockResolvedValue(null);
    const server = await app(); try {
      expect((await server.inject("/contacts/outro/messages?page=2")).statusCode).toBe(404);
      expect(mocks.messages).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
});
