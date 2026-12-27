vi.mock("../../lib/prisma", () => ({ prisma: {} }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: vi.fn() }));
import { describe, expect, it, vi } from "vitest";
import { externalSchema } from "../external-automations";
const base = { externalId: "post-1", instagramAccountId: "00000000-0000-4000-8000-000000000001", name: "Oferta", type: "dm_keyword", keyword: "quero", definition: { start: "end", nodes: [{ id: "end", type: "end" }] } };
describe("contrato externo", () => {
  it("recusa DM sem palavra-chave", () => expect(externalSchema.safeParse({ ...base, keyword: undefined }).success).toBe(false));
  it("recusa seleção ambígua entre definição e template", () => expect(externalSchema.safeParse({ ...base, templateId: base.instagramAccountId }).success).toBe(false));
  it("recusa campos extras para impedir atribuição de workspace", () => expect(externalSchema.safeParse({ ...base, workspaceId: "outro" }).success).toBe(false));
  it("aceita definição completa", () => expect(externalSchema.safeParse(base).success).toBe(true));
});

import Fastify from "fastify";
import { externalAutomationRoutes } from "../external-automations";
import { prisma } from "../../lib/prisma";
import { checkZernioAccountStatus } from "../../lib/zernio-status";
it("repete operação com mesmos IDs e rejeita conteúdo diferente", async () => {
  const db = prisma as any;
  let operation: any = null;
  const tx = { $executeRaw: vi.fn(), $queryRaw: vi.fn(), externalAutomation: {
    findUnique: vi.fn(async () => operation),
    create: vi.fn(async ({ data }: any) => operation = { id: "op", ...data }),
    update: vi.fn(async ({ data }: any) => operation = { ...operation, ...data }),
  }, flow: { create: vi.fn(async () => ({ id: "flow" })) }, postTrigger: { create: vi.fn(async () => ({ id: "trigger" })) } };
  db.integrationKey = { findUnique: vi.fn(async () => ({ workspaceId: "w" })) };
  db.zernioConnection = { findUnique: vi.fn(async () => ({ workspaceId: "w" })) };
  db.externalAutomation = tx.externalAutomation;
  Object.assign(tx, { zernioConnection: db.zernioConnection });
  db.$transaction = vi.fn(async (fn: any) => fn(tx));
  vi.mocked(checkZernioAccountStatus).mockResolvedValue({ connected: true } as any);
  const app = Fastify(); await app.register(externalAutomationRoutes);
  const headers = { authorization: `Bearer dmf_${"a".repeat(64)}` };
  const first = await app.inject({ method: "POST", url: "/external/v1/automations", headers, payload: base });
  expect(first.statusCode).toBe(201);
  const second = await app.inject({ method: "POST", url: "/external/v1/automations", headers, payload: base });
  expect(second.statusCode).toBe(200); expect(second.json().triggerId).toBe("trigger");
  expect(tx.flow.create).toHaveBeenCalledOnce(); expect(tx.postTrigger.create).toHaveBeenCalledOnce();
  const conflict = await app.inject({ method: "POST", url: "/external/v1/automations", headers, payload: { ...base, name: "Alterado" } });
  expect(conflict.statusCode).toBe(409);
  db.zernioConnection.findUnique.mockResolvedValue({ workspaceId: "other-workspace" });
  operation = null;
  const denied = await app.inject({ method: "POST", url: "/external/v1/automations", headers, payload: { ...base, externalId: "different" } });
  expect(denied.statusCode).toBe(422);
  expect(denied.json().status).toBe("failed");
  expect(tx.flow.create).toHaveBeenCalledOnce();
  expect(tx.postTrigger.create).toHaveBeenCalledOnce();
  expect((await app.inject({ method: "GET", url: "/external/v1/instances" })).statusCode).toBe(401);
  db.integrationKey.findUnique.mockResolvedValue({ workspaceId: "w", revokedAt: new Date() });
  expect((await app.inject({ method: "GET", url: "/external/v1/instances", headers })).statusCode).toBe(401);
  await app.close();
});
