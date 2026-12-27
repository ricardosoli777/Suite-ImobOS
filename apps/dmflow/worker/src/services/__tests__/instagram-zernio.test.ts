import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptCredential } from "@dmflow/db";

const mocks = vi.hoisted(() => ({ findContact: vi.fn(), findAsset: vi.fn(), loadMedia: vi.fn(), findConnection: vi.fn(), findKey: vi.fn(), log: vi.fn() }));
vi.mock("@dmflow/media", () => ({ loadMedia: mocks.loadMedia }));
vi.mock("@dmflow/db", async (importOriginal) => ({
  ...await importOriginal<typeof import("@dmflow/db")>(),
  getPrisma: () => ({ contact: { findUniqueOrThrow: mocks.findContact }, mediaAsset: { findFirst: mocks.findAsset }, zernioConnection: { findUnique: mocks.findConnection, findUniqueOrThrow: mocks.findConnection }, zernioApiKey: { findUnique: mocks.findKey }, message: { create: mocks.log } }),
}));
vi.mock("../../lib/queue", () => ({ connection: {} }));
vi.mock("../../env", () => ({ env: { ZERNIO_API_KEY: "environment-key" } }));
import { checkFollowStatus, sendDirectMessage, sendPrivateReply, sendStoredMedia } from "../instagram";

const account = { id: "ig-1", workspaceId: "workspace-1" } as any;
const previousEncryptionKey = process.env.META_CREDENTIALS_ENCRYPTION_KEY;
let contact: any;
let request: ReturnType<typeof vi.fn>;
beforeEach(() => {
  process.env.META_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
  contact = { id: "contact-1", igsid: "sender-1", zernioConversationId: "conversation/1", lastPrivateInboundAt: new Date() };
  mocks.findContact.mockReset().mockImplementation(async () => contact);
  mocks.findConnection.mockReset().mockResolvedValue({ id: "link-1", accountId: "remote-1", keySlot: "primary" });
  mocks.findKey.mockReset().mockResolvedValue(null);
  mocks.log.mockReset().mockResolvedValue({});
  mocks.findAsset.mockReset().mockResolvedValue({ id: "asset-1", storageKey: "workspace-1/asset-1.jpg", kind: "image", name: "foto.jpg", contentType: "image/jpeg" });
  mocks.loadMedia.mockReset().mockResolvedValue(Buffer.from("image-bytes"));
  request = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (previousEncryptionKey === undefined) delete process.env.META_CREDENTIALS_ENCRYPTION_KEY;
  else process.env.META_CREDENTIALS_ENCRYPTION_KEY = previousEncryptionKey;
});

describe("Zernio message delivery service", () => {
  it("envia arquivo persistido sem URL manual e sem salvar a URL temporária no fluxo", async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://media.zernio.com/temp/foto.jpg" }), { status: 200 }));
    expect(await sendStoredMedia(account, contact, "image", "asset-1")).toBe(true);
    expect(mocks.findAsset).toHaveBeenCalledWith({ where: { id: "asset-1", workspaceId: "workspace-1", kind: "image" } });
    const [uploadUrl, options] = request.mock.calls[0];
    expect(uploadUrl).toContain("/media/upload-direct"); expect(options.body).toBeInstanceOf(FormData); expect(options.headers["Content-Type"]).toBeUndefined();
    expect(JSON.parse(request.mock.calls[1][1].body).attachmentUrl).toBe("https://media.zernio.com/temp/foto.jpg");
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ content: "[image] foto.jpg", status: "ok" }) }));
  });
  it("não lê arquivo de outro workspace e não faz upload com janela fechada", async () => {
    await sendStoredMedia(account, { ...contact, lastPrivateInboundAt: null }, "image", "asset-1");
    expect(mocks.loadMedia).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
    mocks.findAsset.mockResolvedValue(null);
    await expect(sendStoredMedia(account, contact, "image", "other")).rejects.toThrow("workspace");
    expect(mocks.loadMedia).not.toHaveBeenCalled();
  });
  it("revalida atendimento humano depois do upload, antes de enviar", async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://media.zernio.com/temp/foto.jpg" }), { status: 200 }));
    mocks.findContact.mockResolvedValue({ ...contact, automationPaused: true });
    expect(await sendStoredMedia(account, contact, "image", "asset-1")).toBe("paused");
    expect(request).toHaveBeenCalledTimes(1);
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "human_paused" }) }));
  });
  it("estado de seguidor desconhecido não libera Follow Gate", async () => {
    request.mockResolvedValue(new Response(JSON.stringify({ isFollower: null }), { status: 200 }));
    await expect(checkFollowStatus(account, "sender-1")).rejects.toThrow("não confirmou");
  });
  it("data histórica de comentário não autoriza DM", async () => {
    await sendDirectMessage(account, { ...contact, lastPrivateInboundAt: null, lastInboundAt: new Date() }, "Não deve sair");
    expect(request).not.toHaveBeenCalled();
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ direction: "blocked" }) }));
  });
  it("uses the same primary environment key for follower checks", async () => {
    request.mockResolvedValue(new Response(JSON.stringify({ isFollower: true }), { status: 200 }));
    expect(await checkFollowStatus(account, "sender-1")).toBe(true);
    expect(request.mock.calls[0][1].headers.Authorization).toBe("Bearer environment-key");
  });
  it("uses the environment key for primary connections just like the backend", async () => {
    await sendDirectMessage(account, contact, "Teste");
    expect(request).toHaveBeenCalledWith("https://zernio.com/api/v1/inbox/conversations/conversation%2F1/messages", expect.objectContaining({
      method: "POST", headers: expect.objectContaining({ Authorization: "Bearer environment-key" }),
      body: JSON.stringify({ accountId: "remote-1", message: "Teste" }),
    }));
    expect(mocks.log).toHaveBeenLastCalledWith({ data: expect.objectContaining({ status: "ok", direction: "outbound" }) });
  });

  it.each(["primary", "secondary"])("decrypts the saved %s key and prefers it over environment", async (slot) => {
    mocks.findConnection.mockResolvedValue({ accountId: "remote-1", keySlot: slot });
    mocks.findKey.mockResolvedValue({ apiKey: encryptCredential("first-key"), secondaryApiKey: encryptCredential("second-key") });
    await sendDirectMessage(account, contact, "Teste");
    expect(request.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${slot === "primary" ? "first-key" : "second-key"}`);
  });

  it("never falls back to the primary environment key for a missing secondary key", async () => {
    mocks.findConnection.mockResolvedValue({ accountId: "remote-2", keySlot: "secondary" });
    await expect(sendDirectMessage(account, contact, "Teste")).rejects.toThrow("secondary não configurada");
    expect(request).not.toHaveBeenCalled();
    expect(mocks.log).toHaveBeenCalledWith({ data: expect.objectContaining({ status: "failed" }) });
  });

  it("does not log delivery success on provider rejection", async () => {
    request.mockResolvedValue(new Response("unavailable", { status: 503 }));
    await expect(sendDirectMessage(account, contact, "Teste")).rejects.toThrow("503");
    expect(mocks.log).toHaveBeenCalledOnce();
    expect(mocks.log).toHaveBeenCalledWith({ data: expect.objectContaining({ status: "failed" }) });
  });

  it("requires a real conversation for DMs", async () => {
    await expect(sendDirectMessage(account, { ...contact, zernioConversationId: null }, "Teste")).rejects.toThrow("Conversa Zernio");
    expect(request).not.toHaveBeenCalled();
  });

  it("sends a comment private reply without a conversation ID", async () => {
    await sendPrivateReply(account, "post/1", "comment/1", { ...contact, zernioConversationId: null }, "Oi");
    expect(request.mock.calls[0][0]).toBe("https://zernio.com/api/v1/inbox/comments/post%2F1/comment%2F1/private-reply");
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ accountId: "remote-1", message: "Oi" });
  });

  it("blocks expired messaging windows before contacting the provider", async () => {
    await sendDirectMessage(account, { ...contact, lastPrivateInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000) }, "Teste");
    expect(request).not.toHaveBeenCalled();
    expect(mocks.log).toHaveBeenCalledWith({ data: expect.objectContaining({ direction: "blocked", status: "skipped" }) });
  });
});
