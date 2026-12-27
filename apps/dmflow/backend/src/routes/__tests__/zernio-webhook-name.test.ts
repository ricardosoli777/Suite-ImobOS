import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ find: vi.fn(), key: vi.fn(), update: vi.fn() }));
vi.mock("../../env", () => ({ env: { PUBLIC_API_URL: "https://api.example.test", ZERNIO_API_KEY: "" } }));
vi.mock("../../lib/prisma", () => ({ prisma: {
  zernioConnection: { findUniqueOrThrow: mocks.find, update: mocks.update },
  zernioApiKey: { findUnique: mocks.key },
} }));
vi.mock("@dmflow/db", () => ({ decryptCredential: (v: string) => v, encryptCredential: (v: string) => v }));
import { ensureZernioWebhook } from "../../lib/zernio-webhook";
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it.each(["primary", "secondary", "account-efabe17a-c852-4c4a-86fd-3774d3b4ce36"])("activates a webhook within the provider name limit for %s", async (keySlot) => {
  mocks.find.mockResolvedValue({ id: "connection", workspaceId: "workspace", instagramAccountId: "ig", accountId: "remote", keySlot });
  mocks.key.mockResolvedValue({ apiKey: "key", secondaryApiKey: "key" });
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    return new Response(JSON.stringify(body.name.length <= 50 ? { webhook: { _id: "webhook" } } : { error: "name too long" }), { status: body.name.length <= 50 ? 200 : 400 });
  });
  vi.stubGlobal("fetch", fetcher);
  await ensureZernioWebhook("connection");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ webhookId: "webhook" }) }));
});
