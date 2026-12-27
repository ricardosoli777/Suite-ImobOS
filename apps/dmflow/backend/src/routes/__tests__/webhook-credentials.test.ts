import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), remove: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: { webhookCredential: { findMany: mocks.list, create: mocks.create, deleteMany: mocks.remove } } }));
vi.mock("../../lib/auth", () => ({ requireRole: () => async (req: any, reply: any) => { if (req.headers["x-role"] === "MEMBER") return reply.status(403).send(); } }));
import { webhookCredentialRoutes } from "../webhook-credentials";
const original = process.env.META_CREDENTIALS_ENCRYPTION_KEY;
beforeEach(() => { vi.clearAllMocks(); process.env.META_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64"); mocks.create.mockResolvedValue({ id: "credential-1", name: "Sistema" }); mocks.list.mockResolvedValue([]); mocks.remove.mockResolvedValue({ count: 0 }); });
afterEach(() => { if (original === undefined) delete process.env.META_CREDENTIALS_ENCRYPTION_KEY; else process.env.META_CREDENTIALS_ENCRYPTION_KEY = original; });
async function app() { const server = Fastify(); server.addHook("preHandler", async (req) => { req.workspaceId = "w1"; }); await server.register(webhookCredentialRoutes); return server; }
describe("cofre de credenciais webhook", () => {
  it("cifra token e retorna apenas identificação", async () => {
    const server = await app(); try {
      const response = await server.inject({ method: "POST", url: "/webhook-credentials", payload: { name: "Sistema", token: "private-token" } });
      expect(response.statusCode).toBe(201); expect(response.body).not.toContain("private-token");
      const call = mocks.create.mock.calls[0][0];
      expect(call.data.token).toMatch(/^enc:v1:/); expect(call.data.workspaceId).toBe("w1"); expect(call.select).toEqual({ id: true, name: true });
    } finally { await server.close(); }
  });
  it("listagem não seleciona token e membro não pode consultar", async () => {
    const server = await app(); try {
      await server.inject("/webhook-credentials");
      expect(mocks.list).toHaveBeenCalledWith({ where: { workspaceId: "w1" }, select: { id: true, name: true } });
      expect((await server.inject({ url: "/webhook-credentials", headers: { "x-role": "MEMBER" } })).statusCode).toBe(403);
    } finally { await server.close(); }
  });
  it("exclusão é restrita ao workspace", async () => {
    const server = await app(); try {
      expect((await server.inject({ method: "DELETE", url: "/webhook-credentials/other" })).statusCode).toBe(404);
      expect(mocks.remove).toHaveBeenCalledWith({ where: { id: "other", workspaceId: "w1" } });
    } finally { await server.close(); }
  });
});
