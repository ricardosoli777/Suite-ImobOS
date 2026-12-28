import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ reserve: vi.fn(), process: vi.fn(), find: vi.fn(), update: vi.fn(), catalog: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: { flowGeneration: { findFirst: mocks.find, updateMany: mocks.update } } }));
vi.mock("../../lib/flow-generation", async importOriginal => ({ ...await importOriginal<typeof import("../../lib/flow-generation")>(), reserveGeneration: mocks.reserve, processGeneration: mocks.process }));
vi.mock("../../lib/flow-ai-provider", async importOriginal => ({ ...await importOriginal<typeof import("../../lib/flow-ai-provider")>(), fetchProviderCatalog: mocks.catalog }));
import { flowGenerationRoutes } from "../flow-generation";
const request = { provider: "openai", model: "gpt-6.1-sol", description: "Crie uma saudação e encerre a automação", requestKey: "00000000-0000-4000-8000-000000000001" };
beforeEach(() => { vi.clearAllMocks(); mocks.reserve.mockResolvedValue({ job: { id: "j", phase: "generating" }, created: true }); mocks.process.mockResolvedValue(undefined); });
async function call(method: "POST" | "GET", url: string, payload?: Record<string, unknown>, role = "OWNER", key?: string) {
 const app = Fastify();
 app.addHook("preHandler", async req => { req.workspaceId = "workspace"; req.userId = "user"; req.role = role as any; });
 await app.register(flowGenerationRoutes);
 try { return await app.inject({ method, url, payload, headers: key ? { "x-flow-ai-key": key } : {} }); } finally { await app.close(); }
}
describe("rota de geração autenticada", () => {
 it("membro sem permissão não gera", async () => { expect((await call("POST", "/flow-ai/generations", request, "MEMBER", "private-key")).statusCode).toBe(403); expect(mocks.reserve).not.toHaveBeenCalled(); });
 it("sem chave tem erro claro e não reserva", async () => { const r = await call("POST", "/flow-ai/generations", request); expect(r.statusCode).toBe(400); expect(r.json().error).toContain("chave"); expect(mocks.reserve).not.toHaveBeenCalled(); });
 it("pedido curto falha antes da reserva", async () => { expect((await call("POST", "/flow-ai/generations", { ...request, description: "oi" }, "OWNER", "private-key")).statusCode).toBe(400); });
 it("solicitação repetida não inicia outro processamento", async () => { mocks.reserve.mockResolvedValue({ job: { id: "j", phase: "generating" }, created: false }); expect((await call("POST", "/flow-ai/generations", request, "OWNER", "private-key")).statusCode).toBe(202); expect(mocks.process).not.toHaveBeenCalled(); });
 it("progresso é restrito ao usuário/workspace", async () => { mocks.find.mockResolvedValue(null); expect((await call("GET", "/flow-ai/generations/foreign")).statusCode).toBe(404); expect(mocks.find).toHaveBeenCalledWith({ where: { id: "foreign", workspaceId: "workspace", userId: "user" } }); });
 it("GET /flow-ai/catalog expõe Gemini principal e catálogo dinâmico sem teto", async () => {
  const r = await call("GET", "/flow-ai/catalog");
  expect(r.statusCode).toBe(200);
  expect(r.json()).toMatchObject({ schemaVersion: "1.0.0", primaryProvider: "gemini", dynamic: true, maxModelsCap: null });
 });
 it("POST /flow-ai/models retorna catálogo dinâmico completo e exige papel/chave", async () => {
  mocks.catalog.mockResolvedValue({ schemaVersion: "1.0.0", provider: "gemini", status: "ok", models: ["gemini-9-a"], items: [], totalCount: 1, compatibleCount: 1, pagesFetched: 1, fetchedAt: "2026-12-28T00:00:00Z", cacheHit: false });
  expect((await call("POST", "/flow-ai/models", { provider: "gemini" }, "MEMBER", "private-key")).statusCode).toBe(403);
  expect((await call("POST", "/flow-ai/models", { provider: "gemini" }, "OWNER")).statusCode).toBe(400);
  const ok = await call("POST", "/flow-ai/models", { provider: "gemini" }, "OWNER", "private-key");
  expect(ok.statusCode).toBe(200);
  expect(ok.json()).toMatchObject({ provider: "gemini", status: "ok", models: ["gemini-9-a"] });
 });
});
