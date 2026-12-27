import type { InstagramAccount, Prisma } from "@dmflow/db";
import { getPrisma } from "@dmflow/db";
import { advanceFlowRun } from "./executor";
import { withContactLock } from "./contact-lock";
import type { ButtonOption, FlowNode } from "./node-handlers";
import { checkFollowStatus, fetchInstagramProfile, interpolate, sendDirectMessage, sendPublicCommentReply } from "../services/instagram";

const prisma = getPrisma();

type CommentEvent = {
  kind: "comment";
  postId: string;
  commentId: string;
  fromIgsid: string;
  fromName?: string;
  text: string;
  // Comentário feito durante uma transmissão ao vivo / em conteúdo impulsionado.
  isLive?: boolean;
  adId?: string;
};

type MessageEvent = {
  kind: "message" | "postback" | "story_mention" | "referral";
  storyId?: string;
  referral?: { ref?: string; ad_id?: string };
  fromIgsid: string;
  text: string;
};

export type InstagramEvent = CommentEvent | MessageEvent;

// RF01, RF02, RNF01 — decide qual trigger/flow_run corresponde a um evento
// cru. Apenas mensagens/postbacks renovam a janela privada; comentários
// permitem a resposta privada inicial pelo caminho específico. RF17: `account` já
// vem resolvida (worker/src/index.ts, a partir do `entry[].id` do payload) —
// é ela que dá o workspace de tudo daqui pra baixo.
export async function resolveEvent(event: InstagramEvent, account: InstagramAccount, inbound?: { eventId?: string; conversationId?: string; name?: string; username?: string; avatarUrl?: string }): Promise<void> {
  return withContactLock(account.id, event.fromIgsid, async () => {
    if (!inbound?.eventId) return resolveEventLocked(event, account, inbound);
    const raw = await prisma.rawEvent.findUniqueOrThrow({ where: { id: inbound.eventId } });
    if (raw.processed || raw.dispatchState === "completed") return;
    if (["processing", "uncertain"].includes(raw.dispatchState)) throw new Error("Evento com efeito incerto: requer revisão antes de reprocessar");
    await prisma.rawEvent.update({ where: { id: raw.id }, data: { dispatchState: "processing" } });
    try {
      await resolveEventLocked(event, account, inbound);
      await prisma.rawEvent.update({ where: { id: raw.id }, data: { dispatchState: "completed" } });
    } catch (error) {
      await prisma.rawEvent.update({ where: { id: raw.id }, data: { dispatchState: "uncertain" } });
      throw error;
    }
  });
}

async function resolveEventLocked(event: InstagramEvent, account: InstagramAccount, inbound?: { conversationId?: string; name?: string; username?: string; avatarUrl?: string }): Promise<void> {
  // Comentário do próprio dono da conta (ex: teste manual) nunca deve virar
  // contato nem disparar flow — a Meta recusaria a DM de qualquer forma, mas
  // filtrar aqui evita ruído em contacts/flow_runs e uma chamada de API que
  // sempre falharia.
  if (event.kind === "comment" && event.fromIgsid === account.igUserId) return;

  const receivedAt = new Date();
  const privateInteractionAt = event.kind !== "comment" && event.kind !== "referral" ? receivedAt : null;
  let contact = await prisma.contact.upsert({
    where: { instagramAccountId_igsid: { instagramAccountId: account.id, igsid: event.fromIgsid } },
    update: { lastInboundAt: receivedAt, ...(privateInteractionAt ? { lastPrivateInboundAt: privateInteractionAt } : {}), instagramAccountId: account.id, ...(inbound ? { zernioConversationId: inbound.conversationId, name: inbound.name, username: inbound.username, avatarUrl: inbound.avatarUrl } : {}) },
    create: {
      workspaceId: account.workspaceId,
      instagramAccountId: account.id,
      igsid: event.fromIgsid,
      name: "fromName" in event ? event.fromName : undefined,
      lastInboundAt: receivedAt,
      lastPrivateInboundAt: privateInteractionAt,
      ...(inbound ? { zernioConversationId: inbound.conversationId, name: inbound.name, username: inbound.username, avatarUrl: inbound.avatarUrl } : {}),
    },
  });

  if (event.kind === "referral") {
    await prisma.contact.update({ where: { id: contact.id }, data: { attributes: { ...((contact.attributes ?? {}) as Record<string, unknown>), pending_referral: event.referral as Prisma.InputJsonValue, pending_referral_at: receivedAt.toISOString() } } });
    return;
  }
  if (event.kind === "message" && !event.referral) {
    const attributes = (contact.attributes ?? {}) as Record<string, unknown>;
    if (attributes.pending_referral && typeof attributes.pending_referral_at === "string" && receivedAt.getTime() - new Date(attributes.pending_referral_at).getTime() < 86400000) {
      event = { ...event, referral: attributes.pending_referral as { ref?: string; ad_id?: string } };
    }
  }
  if (contact.automationPaused) {
    await prisma.message.create({ data: { contactId: contact.id, direction: "inbound", content: event.text } });
    return;
  }

  // Contato sem nome/username salvo (típico de quem chegou só por DM, já que
  // o webhook de `messages` não manda o nome junto) — busca na Graph API pra
  // {{name}} funcionar igual funciona pra quem veio de comentário.
  if (!contact.name && !contact.username) {
    const profile = await fetchInstagramProfile(account, contact.igsid);
    if (profile?.name || profile?.username) {
      contact = await prisma.contact.update({
        where: { id: contact.id },
        data: { name: profile.name, username: profile.username, avatarUrl: profile.profilePic },
      });
    }
  }

  if (event.kind === "comment") {
    // Gatilho de post/reel específico continua tendo prioridade (comportamento anterior);
    // Live e anúncio só entram quando nenhum gatilho do post correspondeu.
    const trigger = await findCommentTrigger(account.workspaceId, account.id, event.postId, event.text)
      ?? await findSpecialCommentTrigger(account.workspaceId, account.id, event);
    // Guarda o comentário mesmo sem match, pra aparecer no histórico/dashboard
    // ("o que a pessoa falou") — não dispara nada, só registro (RF02).
    await prisma.message.create({ data: { contactId: contact.id, direction: "inbound", content: event.text } });
    if (!trigger) return; // RF02: comentário sem match, ignora

    if (trigger.publicReplyText) {
      // "Growth tool" tipo ManyChat: responde publicamente no comentário
      // (prova social) antes de seguir com a automação em privado. Erro aqui
      // não deve travar o fluxo — só loga.
      await sendPublicCommentReply(account, event.postId, event.commentId, interpolate(trigger.publicReplyText, contact)).catch(
        (err) => console.error(`[worker] resposta pública do trigger ${trigger.id} falhou:`, (err as Error).message),
      );
    }

    await startFlowRun(contact.id, trigger, {
      originCommentId: event.commentId,
      originPostId: event.postId,
      // `pendingPrivateReply` faz o primeiro node de texto puro (sem CTA)
      // sair via Private Reply em vez de DM direta — ver node-handlers.ts.
      pendingPrivateReply: true,
    });
    return;
  }

  // event.kind === "message" | "postback": avança um flow_run que estava "waiting"
  const run = await prisma.flowRun.findFirst({
    where: { contactId: contact.id, status: "waiting" },
    orderBy: { updatedAt: "desc" },
  });

  await prisma.message.create({ data: { contactId: contact.id, direction: "inbound", content: event.text } });
  if (event.kind === "story_mention") {
    // Menção não tem texto para capturar: não avança conversa em andamento nem usa a resposta padrão.
    if (!run) await tryStartFromStoryMention(account.workspaceId, account.id, contact.id);
    return;
  }
  if (event.kind === "message") {
    const attributes = { ...((contact.attributes ?? {}) as Record<string, unknown>), last_message: event.text.slice(0, 6000), ...(event.referral ? { pending_referral: null, pending_referral_at: null } : {}) };
    await prisma.contact.update({ where: { id: contact.id }, data: { attributes: attributes as Prisma.InputJsonValue } });
  }

  if (!run) {
    // Sem flow_run ativo: talvez seja uma DM "fria" com palavra-chave de trigger.
    if (event.kind === "message") {
      const types = [...(event.referral ? ["referral"] : []), ...(event.storyId ? ["story_reply"] : [])];
      if (types.length) {
        const candidates = await prisma.postTrigger.findMany({ where: { workspaceId: account.workspaceId, active: true, type: { in: types }, OR: [{ instagramAccountId: account.id }, { instagramAccountId: null }] } });
        const ordered = [...candidates].sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type) || Number(Boolean(b.instagramAccountId)) - Number(Boolean(a.instagramAccountId)) || a.id.localeCompare(b.id));
        const trigger = ordered.find(t => t.type === "referral"
          ? Boolean(t.keyword && [event.referral?.ref, event.referral?.ad_id].includes(t.keyword))
          : (!t.postId || t.postId === event.storyId) && (!t.keyword?.trim() || event.text.toLowerCase().includes(t.keyword.trim().toLowerCase())));
        if (trigger) { await startFlowRun(contact.id, trigger, { storyId: event.storyId ?? null, referral: event.referral ?? null }); return; }
      }
      await tryStartFromDirectMessage(account.workspaceId, account.id, contact.id, event.text);
    }
    return;
  }

  if (event.kind === "postback") {
    await advanceToButtonTarget(account, run.id, event.text);
    return;
  }

  await advanceFlowRun(run.id, { capturedText: event.text });
}

// RF02 — trigger de comentário: com palavra-chave, dispara se o comentário
// CONTIVER a palavra (não precisa ser idêntico); sem palavra-chave, dispara
// em qualquer comentário do post. Se houver os dois tipos configurados pro
// mesmo post, a palavra-chave específica tem prioridade sobre o "qualquer".
async function findCommentTrigger(
  workspaceId: string,
  accountId: string,
  postId: string,
  text: string,
): Promise<{ id: string; flowId: string; publicReplyText: string | null; type?: string; keyword?: string | null; postId?: string | null } | null> {
  const candidates = await prisma.postTrigger.findMany({
    where: { workspaceId, type: "comment", postId, active: true, OR: [{ instagramAccountId: accountId }, { instagramAccountId: null }] },
  });

  const byKeyword = candidates.find(
    (t) => t.keyword && text.toLowerCase().includes(t.keyword.toLowerCase()),
  );
  if (byKeyword) return byKeyword;

  return candidates.find((t) => !t.keyword) ?? null;
}

// Comentário em Live ou em conteúdo impulsionado: gatilhos sem post fixo, pois o ID da
// transmissão/anúncio não existe antes do evento. Palavra-chave específica vence o "qualquer".
async function findSpecialCommentTrigger(
  workspaceId: string,
  accountId: string,
  event: { text: string; isLive?: boolean; adId?: string },
) {
  const types = [...(event.isLive ? ["live_comment"] : []), ...(event.adId ? ["ad_comment"] : [])];
  if (!types.length) return null;
  const candidates = await prisma.postTrigger.findMany({
    where: { workspaceId, type: { in: types }, active: true, OR: [{ instagramAccountId: accountId }, { instagramAccountId: null }] },
  });
  const ordered = [...candidates].sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type)
    || Number(Boolean(b.instagramAccountId)) - Number(Boolean(a.instagramAccountId)) || a.id.localeCompare(b.id));
  const text = event.text.toLowerCase();
  return ordered.find((t) => t.keyword?.trim() && text.includes(t.keyword.trim().toLowerCase()))
    ?? ordered.find((t) => !t.keyword?.trim()) ?? null;
}

// Menção ao perfil em Story público: entrada própria, por DM, sem palavra-chave.
async function tryStartFromStoryMention(workspaceId: string, accountId: string, contactId: string): Promise<void> {
  const candidates = await prisma.postTrigger.findMany({
    where: { workspaceId, type: "story_mention", active: true, OR: [{ instagramAccountId: accountId }, { instagramAccountId: null }] },
  });
  const trigger = [...candidates].sort((a, b) => Number(Boolean(b.instagramAccountId)) - Number(Boolean(a.instagramAccountId)) || a.id.localeCompare(b.id))[0];
  if (trigger) await startFlowRun(contactId, trigger, {});
}

// RF (novo) — trigger de "DM com palavra-chave": dispara um flow pra quem manda
// DM direta contendo a palavra, sem precisar ter comentado em nenhum post.
async function tryStartFromDirectMessage(workspaceId: string, accountId: string, contactId: string, text: string): Promise<void> {
  const candidates = await prisma.postTrigger.findMany({
    where: { workspaceId, type: { in: ["dm_keyword", "dm_default"] }, active: true, OR: [{ instagramAccountId: accountId }, { instagramAccountId: null }] },
  });

  // Specific keywords win; the default is used only when nothing matched.
  const ordered = [...candidates].sort((a, b) => Number(Boolean(b.instagramAccountId)) - Number(Boolean(a.instagramAccountId)) || a.id.localeCompare(b.id));
  const trigger = ordered.find(t => t.type === "dm_keyword" && t.keyword?.trim() && text.toLowerCase().includes(t.keyword.toLowerCase()))
    ?? ordered.find(t => t.type === "dm_default");
  if (!trigger) return;

  await startFlowRun(contactId, trigger, {});
}

async function startFlowRun(
  contactId: string,
  trigger: { id: string; flowId: string; type?: string; keyword?: string | null; postId?: string | null },
  extraContext: Record<string, unknown>,
): Promise<void> {
  const active = await prisma.flowRun.findFirst({ where: { contactId, status: { in: ["running", "waiting", "scheduled", "paused"] } } });
  if (active) {
    await prisma.message.create({ data: { contactId, direction: "blocked", content: "[flow] nova entrada durante conversa ativa", status: "automation_busy", reason: "A conversa já possui uma execução ativa; nenhum segundo fluxo foi iniciado" } });
    return;
  }

  const flow = await prisma.flow.findUniqueOrThrow({ where: { id: trigger.flowId } });
  if (flow.state === "draft") return;
  await prisma.postTrigger.update({ where: { id: trigger.id }, data: { hitCount: { increment: 1 } } });
  const definition = flow.definition as unknown as { start: string };

  const run = await prisma.flowRun.create({
    data: {
      contactId,
      flowId: flow.id,
      triggerId: trigger.id,
      currentNode: definition.start,
      status: "running",
      context: { ...extraContext, definitionSnapshot: flow.definition, flowVersion: flow.version, postbackVersion: 1, triggerSnapshot: { type: trigger.type ?? null, keyword: trigger.keyword ?? null, postId: trigger.postId ?? null } } as Prisma.InputJsonValue,
    },
  });

  await advanceFlowRun(run.id);
}

// RF15 — follow gate: se o botão clicado exige seguir a conta, só avança
// quando `checkFollowStatus` confirma. Do contrário reenvia o mesmo prompt
// (não avança currentNode) pra dar outra chance, igual documentado no
// OpenReply — nunca trava um seguidor de verdade (fail-open no service).
async function advanceToButtonTarget(account: InstagramAccount, flowRunId: string, payload: string): Promise<void> {
  const run = await prisma.flowRun.findUniqueOrThrow({
    where: { id: flowRunId },
    include: { flow: true, contact: true },
  });
  const context = (run.context ?? {}) as Record<string, unknown>;
  const definition = (context.definitionSnapshot ?? run.flow.definition) as unknown as { nodes: FlowNode[] };
  if (payload.startsWith("df:")) {
    try {
      const [runId, nodeId, target] = JSON.parse(payload.slice(3));
      if (runId !== run.id || nodeId !== run.currentNode || typeof target !== "string") return;
      payload = target;
    } catch { return; }
  } else if (context.postbackVersion === 1) return;
  const currentNode = definition.nodes.find((n) => n.id === run.currentNode);
  const options = (currentNode?.options as ButtonOption[] | undefined) ?? [];
  const clicked = options.find((o) => o.next === payload);
  // Um destino recebido não é autorização para navegar no grafo.
  if (!clicked || !definition.nodes.some((node) => node.id === payload)) return;

  let follows = true;
  if (clicked.followGate) {
    try { follows = await checkFollowStatus(account, run.contact.igsid); }
    catch {
      await prisma.message.create({ data: { contactId: run.contact.id, direction: "blocked", content: "[follow gate] verificação indisponível", status: "follow_gate_unknown", reason: "O provedor não confirmou se a pessoa segue; conteúdo preservado" } });
      await sendDirectMessage(account, run.contact, "Ainda não consegui confirmar se você segue nosso perfil. Abra nosso perfil, siga a conta e volte para tocar no botão de confirmação da mensagem.");
      return;
    }
  }
  if (clicked.followGate && !follows) {
    await prisma.message.create({
      data: {
        contactId: run.contact.id,
        direction: "blocked",
        content: `[follow gate] node ${currentNode?.id ?? run.currentNode}`,
        status: "follow_gate_pending",
        reason: "contato ainda não segue a conta — reenviando o prompt (RF15)",
      },
    });
    // payload do postback é o id do node de destino, definido no node "buttons"
    // (ver frontend/components/flow-editor — cada botão carrega seu next node).
    await prisma.flowRun.update({ where: { id: flowRunId }, data: { status: "running" } });
    await advanceFlowRun(flowRunId); // reexecuta o node atual (não avançou currentNode) — reenvia o CTA
    return;
  }

  await prisma.flowRun.update({ where: { id: flowRunId }, data: { currentNode: payload, status: "running" } });
  await advanceFlowRun(flowRunId);
}
