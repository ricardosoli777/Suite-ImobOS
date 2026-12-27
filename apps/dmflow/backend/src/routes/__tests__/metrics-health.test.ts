import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  findConnection: vi.fn(),
  checkMeta: vi.fn(),
  checkZernio: vi.fn(),
  workers: vi.fn(),
  counts: vi.fn(),
}));

vi.mock("@dmflow/db", () => ({ listInstagramAccounts: mocks.listAccounts }));
vi.mock("../../lib/prisma", () => ({
  prisma: {
    rawEvent: { findFirst: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0) },
    zernioConnection: { findMany: mocks.findConnection },
  },
}));
vi.mock("../../lib/queue", () => ({ instagramEventsQueue: { getJobCounts: mocks.counts, getWorkers: mocks.workers } }));
vi.mock("../instagram-accounts", () => ({ checkInstagramConnection: mocks.checkMeta }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: mocks.checkZernio }));

import { metricsRoutes } from "../metrics";

beforeEach(() => {
  mocks.listAccounts.mockReset().mockResolvedValue([{
    id: "instagram-1",
    igUsername: "example",
    pageAccessToken: "",
    igUserId: "pending-1",
    graphApiVersion: "v21.0",
  }]);
  mocks.findConnection.mockReset().mockResolvedValue([]);
  mocks.checkMeta.mockReset().mockResolvedValue({ connected: false, error: "Faltam credenciais" });
  mocks.checkZernio.mockReset().mockResolvedValue({ connected: true, providerHealthy: true, webhookHealthy: true, username: "example" });
  mocks.workers.mockReset().mockResolvedValue([{ id: "worker-1" }]);
  mocks.counts.mockReset().mockResolvedValue({});
});

async function health() {
  const server = Fastify();
  server.addHook("preHandler", async (req) => { req.workspaceId = "workspace-1"; });
  await server.register(metricsRoutes);
  try {
    const response = await server.inject({ method: "GET", url: "/metrics/health" });
    expect(response.statusCode).toBe(200);
    return response.json();
  } finally {
    await server.close();
  }
}

describe("dashboard connection health", () => {
  it("uses the Zernio API check for an account linked through Zernio", async () => {
    mocks.findConnection.mockResolvedValue([{ instagramAccountId: "instagram-1", accountId: "zernio-1", keySlot: "primary", username: "example", webhookId: "webhook-1" }]);
    expect((await health()).accounts[0]).toEqual({
      id: "instagram-1",
      igUsername: "example",
      connectionMethod: "zernio",
      zernioKeySlot: "primary",
      connected: true,
      providerHealthy: true,
      webhookHealthy: true,
      username: "example",
    });
    expect(mocks.checkZernio).toHaveBeenCalledWith(expect.objectContaining({ accountId: "zernio-1", keySlot: "primary" }));
    expect(mocks.checkMeta).not.toHaveBeenCalled();
  });

  it("keeps a linked account visible but flags a temporary Zernio validation failure", async () => {
    mocks.findConnection.mockResolvedValue([{ instagramAccountId: "instagram-1", accountId: "zernio-2", keySlot: "secondary", username: "example", webhookId: "webhook-2" }]);
    mocks.checkZernio.mockResolvedValue({ connected: false, providerHealthy: false, webhookHealthy: false, username: "example", error: "Não foi possível validar a conexão com o Zernio" });
    expect((await health()).accounts[0]).toEqual({
      id: "instagram-1",
      igUsername: "example",
      connectionMethod: "zernio",
      zernioKeySlot: "secondary",
      connected: false,
      providerHealthy: false,
      webhookHealthy: false,
      username: "example",
      error: "Não foi possível validar a conexão com o Zernio",
    });
    expect(mocks.checkZernio).toHaveBeenCalledWith(expect.objectContaining({ accountId: "zernio-2", keySlot: "secondary" }));
  });

  it("marks old accounts for Zernio migration without claiming they are connected", async () => {
    expect((await health()).accounts[0]).toEqual({
      id: "instagram-1",
      igUsername: "example",
      connectionMethod: "legacy",
      connected: false,
      error: "Conecte esta conta pelo Zernio em Configurações",
    });
    expect(mocks.checkMeta).not.toHaveBeenCalled();
    expect(mocks.checkZernio).not.toHaveBeenCalled();
  });

  it("does not report a healthy worker just because the queue is empty", async () => {
    mocks.workers.mockResolvedValue([]);
    expect(await health()).toMatchObject({ workerLikelyDown: true, workerCount: 0, queueConnected: true });
  });

  it("reports queue failures instead of showing a green worker", async () => {
    mocks.counts.mockRejectedValue(new Error("Redis down"));
    expect(await health()).toMatchObject({ workerLikelyDown: true, queueConnected: false, queueError: expect.any(String) });
  });
});
