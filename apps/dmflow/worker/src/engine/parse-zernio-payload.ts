import type { InstagramEvent } from "./resolve-event";

export type ZernioInbound = {
  id: string;
  event: "message.received";
  account: { accountId?: string; id?: string; platform: string };
  conversation: { id: string; participantId?: string };
  message: {
    platform: string;
    direction: string;
    text?: string | null;
    attachments?: Array<{ type?: string; originalType?: string }> | null;
    sender: { id: string; name?: string; username?: string; picture?: string };
  };
  metadata?: { quickReplyPayload?: string; postbackPayload?: string; isStoryMention?: boolean; storyReply?: { storyId?: string }; referral?: { ref?: string; ad_id?: string } } | null;
};

export function parseZernioPayload(payload: unknown): { accountId: string; conversationId: string; event: InstagramEvent; sender: ZernioInbound["message"]["sender"] } | null {
  const referral = payload as { event?: string; account?: { platform?: string; accountId?: string; id?: string }; conversation?: { id?: string }; sender?: ZernioInbound["message"]["sender"]; referral?: { ref?: string; ad_id?: string } };
  if (referral.event === "referral.received") {
    const accountId = referral.account?.accountId ?? referral.account?.id;
    if (referral.account?.platform !== "instagram" || !accountId || !referral.conversation?.id || !referral.sender?.id || !referral.referral) return null;
    return { accountId, conversationId: referral.conversation.id, sender: referral.sender, event: { kind: "referral", fromIgsid: referral.sender.id, text: "[Origem de campanha]", referral: referral.referral } };
  }
  const data = payload as Partial<ZernioInbound>;
  if (data.event !== "message.received" || data.account?.platform !== "instagram" ||
      data.message?.platform !== "instagram" || data.message.direction !== "incoming") return null;
  const accountId = data.account.accountId ?? data.account.id;
  const sender = data.message.sender;
  const conversationId = data.conversation?.id;
  if (!accountId || !sender?.id || !conversationId) return null;
  const clicked = data.metadata?.quickReplyPayload ?? data.metadata?.postbackPayload;
  // Menção ao perfil em Story chega como anexo "share" sem texto. Só vira evento próprio quando
  // não há texto nem clique: mensagem com texto continua sendo DM comum, como antes.
  if (!clicked && !data.message.text) {
    if (data.metadata?.isStoryMention !== true && !data.message.attachments?.some((item) => item?.originalType === "story_mention")) return null;
    return { accountId, conversationId, sender, event: { kind: "story_mention", fromIgsid: sender.id, text: "[Menção em Story]" } };
  }
  return {
    accountId,
    conversationId,
    sender,
    event: clicked
      ? { kind: "postback", fromIgsid: sender.id, text: clicked }
      : { kind: "message", fromIgsid: sender.id, text: data.message.text!,
          ...(data.metadata?.storyReply?.storyId ? { storyId: data.metadata.storyReply.storyId } : {}),
          ...(data.metadata?.referral ? { referral: data.metadata.referral } : {}) },
  };
}

export function parseZernioComment(payload: unknown): { accountId: string; event: InstagramEvent; author: { id: string; name?: string; username?: string; picture?: string | null } } | null {
  const data = payload as {
    event?: string;
    account?: { accountId?: string; id?: string; platform?: string };
    comment?: { id?: string; platform?: string; platformPostId?: string; text?: string; isLive?: boolean; ad?: { id?: string } | null; author?: { id: string; name?: string; username?: string; picture?: string | null; isOwnAccount?: boolean } };
  };
  if (data.event !== "comment.received" || data.account?.platform !== "instagram" ||
      data.comment?.platform !== "instagram" || data.comment.author?.isOwnAccount) return null;
  const accountId = data.account.accountId ?? data.account.id;
  const comment = data.comment;
  if (!accountId || !comment.id || !comment.platformPostId || !comment.author?.id) return null;
  return {
    accountId,
    author: comment.author,
    event: { kind: "comment", postId: comment.platformPostId, commentId: comment.id,
      fromIgsid: comment.author.id, fromName: comment.author.name ?? comment.author.username, text: comment.text ?? "",
      // Só presentes quando o Zernio os informa: comentário comum mantém o formato anterior.
      ...(comment.isLive === true ? { isLive: true } : {}),
      ...(typeof comment.ad?.id === "string" && comment.ad.id ? { adId: comment.ad.id } : {}) },
  };
}
