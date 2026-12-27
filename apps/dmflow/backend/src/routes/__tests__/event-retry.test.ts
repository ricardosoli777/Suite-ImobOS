import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn(), getJob: vi.fn(), add: vi.fn(), messages: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: { rawEvent: { findFirst: mocks.find, update: mocks.update }, contact: { count: async () => 3 }, postTrigger: { count: async () => 2 }, flowRun: { count: async () => 4 }, message: { count: mocks.messages } } }));
vi.mock("../../lib/queue", () => ({ instagramEventsQueue: { getJob: mocks.getJob, add: mocks.add } }));
vi.mock("../../lib/auth", () => ({ requireRole: () => async () => {} }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: vi.fn() }));
import { metricsRoutes } from "../metrics";
beforeEach(() => { vi.clearAllMocks(); mocks.find.mockResolvedValue({ id: "e1", dispatchState: "failed", processed: false }); mocks.getJob.mockResolvedValue(null); mocks.messages.mockResolvedValue(1); });
async function app() { const server = Fastify(); server.addHook("preHandler", async (req) => { req.workspaceId = "w1"; }); await server.register(metricsRoutes); return server; }
describe("diagnóstico e reprocessamento seguro", () => {
  it("reprocessa falha anterior aos efeitos", async () => {
    const server = await app(); try {
      expect((await server.inject({ method: "POST", url: "/events/e1/retry" })).statusCode).toBe(202);
      expect(mocks.find).toHaveBeenCalledWith({ where: { id: "e1", workspaceId: "w1" } });
      expect(mocks.add).toHaveBeenCalledWith("process-event", { eventId: "e1" }, { jobId: "e1" });
    } finally { await server.close(); }
  });
  it.each(["processing", "uncertain", "completed"])("não repete evento %s", async (state) => {
    mocks.find.mockResolvedValue({ id: "e1", dispatchState: state, processed: false });
    const server = await app(); try {
      expect((await server.inject({ method: "POST", url: "/events/e1/retry" })).statusCode).toBe(409);
      expect(mocks.add).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("métrica de aceitas exige status ok e exclui logs antigos de webhook", async () => {
    const server = await app(); try {
      const response = await server.inject("/metrics/overview");
      expect(response.json().messagesSent).toBe(1);
      expect(mocks.messages).toHaveBeenCalledWith({ where: { direction: "outbound", status: "ok", content: { not: { startsWith: "[webhook]" } }, contact: { workspaceId: "w1" } } });
    } finally { await server.close(); }
  });
});
