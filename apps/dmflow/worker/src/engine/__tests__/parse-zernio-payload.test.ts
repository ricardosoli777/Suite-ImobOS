import { describe, expect, it } from "vitest";
import { parseZernioComment, parseZernioPayload } from "../parse-zernio-payload";

const base = {
  id: "event-1",
  event: "message.received",
  account: { accountId: "account-rica", platform: "instagram" },
  conversation: { id: "conversation-1" },
  message: { platform: "instagram", direction: "incoming", text: "oi", sender: { id: "igsid-1", name: "Cliente" } },
};

describe("parseZernioPayload", () => {
  it("preserva contexto documentado de Story e anúncio", () => {
    expect(parseZernioPayload({ ...base, metadata: { storyReply: { storyId: "s1" }, referral: { ref: "campanha" } } })?.event).toMatchObject({ kind: "message", storyId: "s1", referral: { ref: "campanha" } });
  });
  it("clique sem mensagem vira atribuição e exige identidade válida", () => {
    const payload = { event: "referral.received", account: base.account, conversation: base.conversation, sender: base.message.sender, referral: { ref: "campanha" } };
    expect(parseZernioPayload(payload)?.event).toMatchObject({ kind: "referral", referral: { ref: "campanha" } });
    expect(parseZernioPayload({ ...payload, sender: {} })).toBeNull();
  });
  it("preserva conta, conversa e remetente da DM", () => {
    expect(parseZernioPayload(base)).toEqual({
      accountId: "account-rica", conversationId: "conversation-1",
      sender: { id: "igsid-1", name: "Cliente" },
      event: { kind: "message", fromIgsid: "igsid-1", text: "oi" },
    });
  });

  it("usa payload do botão em vez do texto visível", () => {
    expect(parseZernioPayload({ ...base, metadata: { quickReplyPayload: "node-2" } })?.event)
      .toEqual({ kind: "postback", fromIgsid: "igsid-1", text: "node-2" });
  });

  it("ignora mensagens de saída e de outra plataforma", () => {
    expect(parseZernioPayload({ ...base, message: { ...base.message, direction: "outgoing" } })).toBeNull();
    expect(parseZernioPayload({ ...base, account: { accountId: "other", platform: "facebook" } })).toBeNull();
  });
});

describe("parseZernioComment", () => {
  it("usa o ID nativo do post para localizar o trigger", () => {
    expect(parseZernioComment({
      event: "comment.received", account: { accountId: "account-rica", platform: "instagram" },
      comment: { id: "comment-1", postId: null, platformPostId: "post-native-1", platform: "instagram", text: "quero", author: { id: "igsid-1", username: "cliente" } },
    })).toEqual({
      accountId: "account-rica", author: { id: "igsid-1", username: "cliente" },
      event: { kind: "comment", postId: "post-native-1", commentId: "comment-1", fromIgsid: "igsid-1", fromName: "cliente", text: "quero" },
    });
  });

  it("ignora comentário da própria conta", () => {
    expect(parseZernioComment({
      event: "comment.received", account: { accountId: "account-rica", platform: "instagram" },
      comment: { id: "comment-1", platformPostId: "post-1", platform: "instagram", author: { id: "owner", isOwnAccount: true } },
    })).toBeNull();
  });

  const comment = (extra: object) => ({
    event: "comment.received", account: { accountId: "account-rica", platform: "instagram" },
    comment: { id: "comment-1", platformPostId: "post-1", platform: "instagram", text: "quero", author: { id: "igsid-1" }, ...extra },
  });
  it("comentário comum não ganha campos de Live nem de anúncio", () => {
    const event = parseZernioComment(comment({}))!.event;
    expect(event).not.toHaveProperty("isLive");
    expect(event).not.toHaveProperty("adId");
  });
  it("marca comentário feito durante Live", () => {
    expect(parseZernioComment(comment({ isLive: true }))!.event).toMatchObject({ kind: "comment", isLive: true });
    expect(parseZernioComment(comment({ isLive: false }))!.event).not.toHaveProperty("isLive");
  });
  it("marca comentário em conteúdo impulsionado com o ID do anúncio", () => {
    expect(parseZernioComment(comment({ ad: { id: "ad-9", title: "Oferta" } }))!.event).toMatchObject({ adId: "ad-9" });
    expect(parseZernioComment(comment({ ad: {} }))!.event).not.toHaveProperty("adId");
  });
});

describe("menção em Story", () => {
  it("reconhece o indicador documentado sem depender de anexo", () => {
    expect(parseZernioPayload({ ...base, message: { ...base.message, text: null }, metadata: { isStoryMention: true } })?.event.kind).toBe("story_mention");
    expect(parseZernioPayload({ ...base, message: { ...base.message, text: null }, metadata: { isStoryMention: false } })).toBeNull();
  });
  const mention = (message: object) => ({
    id: "event-2", event: "message.received", account: { accountId: "account-rica", platform: "instagram" },
    conversation: { id: "conversation-1" },
    message: { platform: "instagram", direction: "incoming", text: null, sender: { id: "igsid-1" }, ...message },
  });
  it("reconhece menção sem texto como evento próprio", () => {
    expect(parseZernioPayload(mention({ attachments: [{ type: "share", originalType: "story_mention" }] }))?.event)
      .toEqual({ kind: "story_mention", fromIgsid: "igsid-1", text: "[Menção em Story]" });
  });
  it("anexo sem texto que não é menção continua ignorado", () => {
    expect(parseZernioPayload(mention({ attachments: [{ type: "image" }] }))).toBeNull();
    expect(parseZernioPayload(mention({ attachments: [{ type: "share", originalType: "ig_story" }] }))).toBeNull();
    expect(parseZernioPayload(mention({}))).toBeNull();
  });
  it("mensagem com texto continua sendo DM comum, mesmo com anexo de menção", () => {
    expect(parseZernioPayload(mention({ text: "obrigado!", attachments: [{ type: "share", originalType: "story_mention" }] }))?.event)
      .toEqual({ kind: "message", fromIgsid: "igsid-1", text: "obrigado!" });
  });
  it("clique em botão tem prioridade sobre o anexo", () => {
    expect(parseZernioPayload(mention({ attachments: [{ originalType: "story_mention" }] , }) as any)?.event.kind).toBe("story_mention");
    expect(parseZernioPayload({ ...mention({ attachments: [{ originalType: "story_mention" }] }), metadata: { quickReplyPayload: "n2" } })?.event.kind).toBe("postback");
  });
});

