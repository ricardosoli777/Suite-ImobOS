import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ provider: vi.fn(), key: vi.fn(), request: vi.fn() }));
vi.mock("../../env", () => ({ env: { PUBLIC_API_URL: "https://api.example.com/" } }));
vi.mock("../../routes/zernio", () => ({ checkZernioConnection: mocks.provider, workspaceApiKey: mocks.key, zernio: mocks.request }));
import { checkZernioAccountStatus } from "../zernio-status";

const connection = { id: "link-1", workspaceId: "workspace-1", accountId: "account-1", profileId: "profile-1", keySlot: "secondary", username: "example", webhookId: "hook-1", webhookSecret: "secret" } as any;
const webhook = { _id: "hook-1", isActive: true, url: "https://api.example.com/webhooks/zernio/link-1", events: ["message.received", "comment.received"], accountIds: ["account-1"], profileIds: ["profile-1"], secret: "secret" };

beforeEach(() => {
  mocks.provider.mockReset().mockResolvedValue({ connected: true, username: "example" });
  mocks.key.mockReset().mockResolvedValue("second-key");
  mocks.request.mockReset().mockResolvedValue({ webhooks: [webhook] });
});

describe("Zernio live connection status", () => {
  it("checks the remote webhook with the same account slot", async () => {
    expect(await checkZernioAccountStatus(connection)).toMatchObject({ connected: true, providerHealthy: true, webhookHealthy: true });
    expect(mocks.provider).toHaveBeenCalledWith("workspace-1", "account-1", "secondary");
    expect(mocks.request).toHaveBeenCalledWith("second-key", "/webhooks/settings");
  });

  it.each([
    ["disabled", { isActive: false }, "desativado"],
    ["wrong URL", { url: "https://old.example.com/hook" }, "outro endereço"],
    ["missing events", { events: ["message.received"] }, "assinatura"],
    ["wrong account", { accountIds: ["other"] }, "esta conta"],
    ["wrong profile", { profileIds: ["other"] }, "este perfil"],
    ["wrong secret", { secret: "other-secret" }, "Assinatura"],
    ["blocked messages", { disabledResourceGroups: ["messages"] }, "bloqueados"],
    ["blocked comments", { disabledResourceGroups: ["engagement"] }, "bloqueados"],
  ])("rejects %s even with a saved webhook ID", async (_, patch, error) => {
    mocks.request.mockResolvedValue({ webhooks: [{ ...webhook, ...patch }] });
    expect(await checkZernioAccountStatus(connection)).toMatchObject({ connected: false, webhookHealthy: false, error: expect.stringContaining(error) });
  });

  it("rejects removed webhooks", async () => {
    mocks.request.mockResolvedValue({ webhooks: [] });
    expect(await checkZernioAccountStatus(connection)).toMatchObject({ connected: false, error: expect.stringContaining("não encontrado") });
  });

  it("does not query webhooks with invalid account credentials", async () => {
    mocks.provider.mockResolvedValue({ connected: false, error: "Chave inválida" });
    expect(await checkZernioAccountStatus(connection)).toMatchObject({ connected: false, providerHealthy: false });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("requires local signing credentials", async () => {
    expect(await checkZernioAccountStatus({ ...connection, webhookSecret: null })).toMatchObject({ connected: false, error: "Webhook Zernio não ativado" });
  });

  it("does not expose credentials when the provider fails", async () => {
    mocks.request.mockRejectedValue(new Error("Bearer second-key"));
    const result = await checkZernioAccountStatus(connection);
    expect(result.connected).toBe(false);
    expect(JSON.stringify(result)).not.toContain("second-key");
  });
});
