import Fastify from "fastify";
import jwt from "@fastify/jwt";
import { decryptCredential, encryptCredential } from "@dmflow/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findKey: vi.fn(),
  upsertKey: vi.fn(),
  findConnection: vi.fn(),
  upsertConnection: vi.fn(),
  findInstagramAccount: vi.fn(),
  updateInstagramAccount: vi.fn(),
  checkStatus: vi.fn(),
  saveAccount: vi.fn(),
  webhook: vi.fn(),
}));

vi.mock("@dmflow/db", async (importOriginal) => ({
  ...await importOriginal<typeof import("@dmflow/db")>(), saveInstagramAccount: mocks.saveAccount,
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    zernioApiKey: { findUnique: mocks.findKey, upsert: mocks.upsertKey },
    zernioConnection: { findUnique: mocks.findConnection, upsert: mocks.upsertConnection },
    instagramAccount: { findFirst: mocks.findInstagramAccount, update: mocks.updateInstagramAccount },
  },
}));

vi.mock("../../env", () => ({ env: { ZERNIO_API_KEY: "", PUBLIC_APP_URL: "https://dmflow.example.com" } }));

vi.mock("../../lib/zernio-webhook", () => ({ ensureZernioWebhook: mocks.webhook }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: mocks.checkStatus }));

vi.mock("../../lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/auth")>();
  return {
    ...actual,
    requireAuth: async (req: { workspaceId: string; role: string; userId: string; headers: Record<string, unknown> }) => {
      req.workspaceId = String(req.headers["x-workspace-id"] ?? "workspace-1");
      req.role = String(req.headers["x-test-role"] ?? "OWNER");
      req.userId = "user-1";
    },
  };
});

import { checkZernioConnection, zernioRoutes } from "../zernio";

const encryptionKey = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";
const previousKey = process.env.META_CREDENTIALS_ENCRYPTION_KEY;

beforeEach(() => {
  process.env.META_CREDENTIALS_ENCRYPTION_KEY = encryptionKey;
  mocks.findKey.mockReset().mockResolvedValue(null);
  mocks.upsertKey.mockReset().mockResolvedValue({});
  mocks.findConnection.mockReset().mockResolvedValue(null);
  mocks.upsertConnection.mockReset().mockResolvedValue({ id: "connection-2" });
  mocks.findInstagramAccount.mockReset().mockResolvedValue({ id: "instagram-2" });
  mocks.updateInstagramAccount.mockReset().mockResolvedValue({});
  mocks.checkStatus.mockReset().mockResolvedValue({ connected: false, error: "Webhook desativado" });
  mocks.saveAccount.mockReset().mockResolvedValue({ id: "new-instagram", igUsername: "example" });
  mocks.webhook.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (previousKey === undefined) delete process.env.META_CREDENTIALS_ENCRYPTION_KEY;
  else process.env.META_CREDENTIALS_ENCRYPTION_KEY = previousKey;
});

async function app() {
  const server = Fastify();
  await server.register(jwt, { secret: "test-secret-for-zernio-callback" });
  await server.register(zernioRoutes);
  return server;
}

describe("Zernio API key", () => {
  it("completes the hosted connection by linking a local account and activating its webhook", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ accounts: [{ _id: "remote-1", platform: "instagram", profileId: "profile-1", username: "example" }] }), { status: 200 })));
    const server = await app();
    try {
      const state = server.jwt.sign({ workspaceId: "workspace-1", profileId: "profile-1", slot: "primary" }, { expiresIn: "10m" });
      const response = await server.inject({ method: "GET", url: `/oauth/zernio/callback?state=${state}&connected=instagram&accountId=remote-1&profileId=profile-1` });
      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toContain("zernio=success");
      expect(mocks.saveAccount).toHaveBeenCalledOnce();
      expect(mocks.webhook).toHaveBeenCalledWith("connection-2");
    } finally { await server.close(); }
  });

  it("rejects a hosted callback whose remote account belongs to another profile", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ accounts: [{ _id: "remote-1", platform: "instagram", profileId: "other-profile", username: "example" }] }), { status: 200 })));
    const server = await app();
    try {
      const state = server.jwt.sign({ workspaceId: "workspace-1", profileId: "profile-1", slot: "primary" }, { expiresIn: "10m" });
      const response = await server.inject({ method: "GET", url: `/oauth/zernio/callback?state=${state}&connected=instagram&accountId=remote-1&profileId=profile-1` });
      expect(response.headers.location).toContain("zernio=error");
      expect(mocks.saveAccount).not.toHaveBeenCalled();
      expect(mocks.upsertConnection).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("creates the local Instagram account automatically when choosing a Zernio account", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ accounts: [{ _id: "remote-1", platform: "instagram", profileId: "profile-1", username: "example" }] }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "POST", url: "/zernio-accounts/select", payload: { accountId: "remote-1", slot: "primary" } });
      expect(response.statusCode).toBe(200);
      expect(mocks.saveAccount).toHaveBeenCalledWith("workspace-1", null, { igUsername: "example" });
      expect(mocks.upsertConnection.mock.calls[0][0].create.instagramAccountId).toBe("new-instagram");
      expect(mocks.webhook).toHaveBeenCalledWith("connection-2");
    } finally { await server.close(); }
  });

  it("reconnects the same remote identity without replacing the account ID", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    mocks.findInstagramAccount.mockResolvedValue({ id: "instagram-2", igUsername: "former-handle" });
    mocks.findConnection.mockImplementation(async ({ where }) => where.workspaceId_keySlot || where.accountId ? { workspaceId: "workspace-1", keySlot: "primary", accountId: "remote-1", instagramAccountId: "instagram-2" } : null);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ accounts: [{ _id: "remote-1", platform: "instagram", profileId: "profile-1", username: "example" }] }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "POST", url: "/zernio-connection/reconnect", payload: { slot: "primary" } });
      expect(response.statusCode).toBe(200);
      expect(mocks.saveAccount).not.toHaveBeenCalled();
      expect(mocks.upsertConnection.mock.calls[0][0].update.instagramAccountId).toBe("instagram-2");
    } finally { await server.close(); }
  });

  it("never attaches legacy history to a different Instagram username", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    mocks.findInstagramAccount.mockResolvedValue({ id: "instagram-2", igUsername: "old-person" });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ accounts: [{ _id: "remote-1", platform: "instagram", profileId: "profile-1", username: "new-person" }] }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "POST", url: "/zernio-accounts/select", payload: { accountId: "remote-1", instagramAccountId: "instagram-2" } });
      expect(response.statusCode).toBe(409);
      expect(mocks.upsertConnection).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });

  it("tests account and webhook together and includes verification time", async () => {
    mocks.findConnection.mockResolvedValue({ id: "link-1" });
    const server = await app();
    try {
      const response = await server.inject({ method: "POST", url: "/zernio-connection/test", payload: { slot: "secondary" } });
      expect(response.json()).toMatchObject({ connected: false, error: "Webhook desativado", checkedAt: expect.any(String) });
      expect(mocks.findConnection).toHaveBeenCalledWith({ where: { workspaceId_keySlot: { workspaceId: "workspace-1", keySlot: "secondary" } } });
    } finally { await server.close(); }
  });

  it.each(["/zernio-connection/test", "/zernio-connection/reconnect"])("prevents members from managing %s", async (url) => {
    const server = await app();
    try {
      expect((await server.inject({ method: "POST", url, headers: { "x-test-role": "MEMBER" }, payload: { slot: "primary" } })).statusCode).toBe(403);
      expect(mocks.webhook).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("does not claim a live connection just because a database row exists", async () => {
    mocks.findConnection.mockResolvedValue({ id: "link-1", accountId: "remote-1", profileId: "profile-1" });
    const server = await app();
    try {
      const response = await server.inject({ method: "GET", url: "/zernio-connection" });
      expect(response.json()).toMatchObject({ connected: false, error: "Webhook desativado" });
      expect(mocks.checkStatus).toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("does not expose the saved key and denies members write access", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: "encrypted-key", secondaryApiKey: null });
    const server = await app();
    try {
      const status = await server.inject({ method: "GET", url: "/zernio-api-key", headers: { "x-test-role": "MEMBER" } });
      expect(status.json()).toEqual({ configured: true, secondaryConfigured: false, canManage: false });

      const update = await server.inject({ method: "PUT", url: "/zernio-api-key", headers: { "x-test-role": "MEMBER" }, payload: { apiKey: "secret-key" } });
      expect(update.statusCode).toBe(403);
      expect(mocks.upsertKey).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it("validates before saving and stores only ciphertext for the current workspace", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ accounts: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const server = await app();
    try {
      const response = await server.inject({ method: "PUT", url: "/zernio-api-key", headers: { "x-workspace-id": "workspace-2" }, payload: { apiKey: "secret-key" } });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ configured: true, connected: true });
      const stored = mocks.upsertKey.mock.calls[0][0];
      expect(stored.where).toEqual({ workspaceId: "workspace-2" });
      expect(stored.create.apiKey).toMatch(/^enc:v1:/);
      expect(decryptCredential(stored.create.apiKey)).toBe("secret-key");
      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer secret-key");
    } finally {
      await server.close();
    }
  });

  it("rejects an invalid key without replacing the stored one", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "PUT", url: "/zernio-api-key", payload: { apiKey: "bad-key" } });
      expect(response.statusCode).toBe(400);
      expect(response.body).not.toContain("bad-key");
      expect(mocks.upsertKey).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it("stores a second encrypted key without replacing the first key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ accounts: [] }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "PUT", url: "/zernio-api-key", payload: { apiKey: "second-key", slot: "secondary" } });
      expect(response.statusCode).toBe(200);
      const stored = mocks.upsertKey.mock.calls[0][0];
      expect(stored.update.apiKey).toBeUndefined();
      expect(decryptCredential(stored.update.secondaryApiKey)).toBe("second-key");
      expect(stored.create.apiKey).toBe("");
    } finally {
      await server.close();
    }
  });

  it("uses the saved workspace key when listing Zernio accounts", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ accounts: [] }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "GET", url: "/zernio-accounts", headers: { "x-workspace-id": "workspace-2" } });
      expect(response.statusCode).toBe(200);
      expect(mocks.findKey).toHaveBeenCalledWith({ where: { workspaceId: "workspace-2" } });
      expect((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].headers.Authorization).toBe("Bearer stored-key");
    } finally {
      await server.close();
    }
  });

  it("validates that the linked Instagram account is still available in Zernio", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("stored-key") });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      accounts: [{ _id: "zernio-account", platform: "instagram", username: "example" }],
    }), { status: 200 })));

    await expect(checkZernioConnection("workspace-1", "zernio-account")).resolves.toEqual({ connected: true, username: "example" });
    await expect(checkZernioConnection("workspace-1", "other-account")).resolves.toEqual({
      connected: false,
      error: "Conta Instagram não encontrada no Zernio",
    });
  });

  it("uses the second key for the second account slot", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("first-key"), secondaryApiKey: encryptCredential("second-key") });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ accounts: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const server = await app();
    try {
      const response = await server.inject({ method: "GET", url: "/zernio-accounts?slot=secondary" });
      expect(response.statusCode).toBe(200);
      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer second-key");
      expect(mocks.findConnection).toHaveBeenCalledWith({ where: { workspaceId_keySlot: { workspaceId: "workspace-1", keySlot: "secondary" } } });
    } finally {
      await server.close();
    }
  });

  it("links a second Zernio account to a different Instagram account", async () => {
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("first-key"), secondaryApiKey: encryptCredential("second-key") });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      accounts: [{ _id: "zernio-2", platform: "instagram", profileId: "profile-2", username: "second" }],
    }), { status: 200 })));
    const server = await app();
    try {
      const response = await server.inject({ method: "POST", url: "/zernio-accounts/select", payload: {
        accountId: "zernio-2", instagramAccountId: "instagram-2", slot: "secondary",
      } });
      expect(response.statusCode).toBe(200);
      const saved = mocks.upsertConnection.mock.calls[0][0];
      expect(saved.where).toEqual({ workspaceId_keySlot: { workspaceId: "workspace-1", keySlot: "secondary" } });
      expect(saved.create).toMatchObject({ accountId: "zernio-2", instagramAccountId: "instagram-2", keySlot: "secondary" });
    } finally {
      await server.close();
    }
  });
});
