import type { Contact, FlowRun, InstagramAccount } from "@dmflow/db";
import { createLinkAttribution, decryptCredential, getPrisma } from "@dmflow/db";
import { env } from "../env";
import { selectRoute, type RouterConfig } from "@dmflow/flow-core";
import { matchesRule, validateCapture } from "./rules";
import { postWebhook } from "../services/safe-webhook";
import type { ButtonAction } from "../services/instagram";
import {
  checkSendRateLimit,
  interpolate,
  sendButtonsMessage,
  sendDirectMessage,
  sendMediaMessage,
  sendStoredMedia,
  sendPrivateReply,
} from "../services/instagram";

const prisma = getPrisma();

// `next` liga o botão a outro node do fluxo (postback); `url` abre um link
// externo direto no cliente; `trackedLinkId` (RF14) resolve pro redirect
// público `/r/:code` do link rastreado escolhido — os três são mutuamente
// exclusivos, só um por botão. `followGate` (RF15, só faz sentido com
// `next`) exige que o contato siga a conta antes de liberar o clique — ver
// `resolve-event.ts::advanceToButtonTarget`.
export type ButtonOption = {
  label: string;
  next?: string;
  url?: string;
  trackedLinkId?: string;
  followGate?: boolean;
  followProfile?: boolean;
};

export type FlowNode = {
  id: string;
  type: "message" | "buttons" | "image" | "audio" | "video" | "delay" | "condition" | "capture" | "tag" | "webhook" | "router" | "end";
  [key: string]: unknown;
};

export type NodeResult = {
  selectedRouteId?: string;
  paused?: boolean;
  error?: string;
  nextNodeId: string | null;
  waitingForInput: boolean;
  /**
   * Presente quando o node precisa pausar e retomar depois de um tempo (node
   * "delay") ou reagendar por causa de rate limit (Wave 6). O executor
   * (`executor.ts`) marca o flow_run como "scheduled" e agenda um job
   * atrasado do BullMQ em vez de continuar o loop na mesma execução.
   */
  delayMs?: number;
  /**
   * Node em que retomar quando `delayMs` está presente. Default é
   * `nextNodeId` (ex: node "Aguardar" — retoma no próximo node depois de
   * esperar). Rate limiting usa o próprio node atual aqui, pra tentar o
   * mesmo envio de novo depois da janela.
   */
  resumeNodeId?: string;
};

type HandlerArgs = {
  node: FlowNode;
  run: FlowRun;
  contact: Contact;
  // RF17 — conta Instagram por onde esse contato chegou; toda função de
  // envio precisa dela pra saber com quais credenciais falar com a Graph
  // API. Ver executor.ts (carregada via `contact.instagramAccount`).
  account: InstagramAccount;
  /** Presente quando o node está sendo retomado após esperar resposta do usuário (ex: capture). */
  resumeInput?: string;
  /**
   * Presente só no primeiro node de um flow_run disparado por comentário,
   * e só uma vez. A primeira mensagem de texto puro (sem CTA — Private
   * Reply não suporta botões/mídia) sai por esse endpoint em vez de DM
   * comum, porque a Meta pode recusar abrir uma conversa nova via envio
   * direto. Ver worker/src/engine/executor.ts.
   */
  privateReply?: { commentId: string; postId: string };
};

/**
 * RNF09 — checa o cap de 750 envios/h da Meta antes de qualquer node que
 * manda mensagem. Se estourou, reagenda o MESMO node (não avança) pra tentar
 * de novo depois, reaproveitando o mecanismo de pausa/retomada do node
 * "delay" (`NodeResult.delayMs`/`resumeNodeId`, ver executor.ts) — a
 * mensagem nunca é perdida, só atrasada.
 */
async function checkRateLimitOrSchedule(
  node: FlowNode,
  contact: Contact,
  account: InstagramAccount,
): Promise<NodeResult | null> {
  const rateLimit = await checkSendRateLimit(account);
  if (rateLimit.allowed) return null;

  await prisma.message.create({
    data: {
      contactId: contact.id,
      direction: "blocked",
      content: `[rate limit] node ${node.id}`,
      status: "rate_limited",
      reason: "cap de 750 envios/hora da Meta atingido — reagendado (RNF09)",
    },
  });

  return { nextNodeId: null, waitingForInput: false, delayMs: rateLimit.retryAfterMs, resumeNodeId: node.id };
}

// Manda texto puro pela Private Reply (se disponível e sem CTA) ou pela DM normal.
async function sendText(
  account: InstagramAccount,
  contact: Contact,
  text: string,
  actions: ButtonAction[],
  privateReply?: { commentId: string; postId: string },
): Promise<boolean> {
  if (privateReply && actions.length === 0) {
    await sendPrivateReply(account, privateReply.postId, privateReply.commentId, contact, text);
    return true;
  }
  return sendDirectMessage(account, contact, text, actions);
}

// RF05 — um handler por tipo de node, testável isoladamente.
export const nodeHandlers: Record<FlowNode["type"], (args: HandlerArgs) => Promise<NodeResult>> = {
  // CTA opcional em qualquer node de conteúdo (message/image/audio/video):
  // se tiver `options`, a mensagem sai com botões e o fluxo espera o clique
  // (postback) em vez de seguir direto pro `next` — mesmo comportamento do
  // node "Botões" dedicado, só que embutido.
  message: async ({ node, run, contact, account, privateReply }) => {
    const limited = await checkRateLimitOrSchedule(node, contact, account);
    if (limited) return limited;

    const actions = await toButtonActions(node.options, account, run, node.id);
    const accepted = await sendText(account, contact, interpolate(String(node.text ?? ""), contact), actions, privateReply);
    if (accepted === false) return { nextNodeId: null, waitingForInput: false, error: "Envio bloqueado: janela privada fechada" };
    return hasPostback(actions)
      ? { nextNodeId: null, waitingForInput: true }
      : { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  // Botões/mídia não passam pela Private Reply (a Meta não aceita anexo nem
  // template nesse endpoint) — se um destes for o node inicial de um fluxo
  // disparado por comentário, a primeira mensagem ainda sai como DM comum e
  // corre o risco de falhar se a conversa nunca foi aberta. Prefira começar
  // o fluxo com um node "Mensagem" de texto puro quando o trigger for comentário.
  buttons: async ({ node, run, contact, account }) => {
    const limited = await checkRateLimitOrSchedule(node, contact, account);
    if (limited) return limited;

    const actions = await toButtonActions(node.options, account, run, node.id);
    if (await sendButtonsMessage(account, contact, interpolate(String(node.text ?? ""), contact), actions) === false) return { nextNodeId: null, waitingForInput: false, error: "Envio bloqueado: janela privada fechada" };
    // Se algum botão for postback, o próximo node é resolvido via clique
    // (ver resolve-event.ts). Se só houver botões de link externo, segue
    // direto pro `next` do node, já que nenhum clique volta pro webhook.
    return hasPostback(actions)
      ? { nextNodeId: null, waitingForInput: true }
      : { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  image: async ({ node, run, contact, account }) => {
    const limited = await checkRateLimitOrSchedule(node, contact, account);
    if (limited) return limited;

    const actions = await toButtonActions(node.options, account, run, node.id);
    const sent = await (node.assetId ? sendStoredMedia(account, contact, "image", String(node.assetId), actions) : sendMediaMessage(account, contact, "image", String(node.url ?? ""), actions));
    if (sent === "paused") return { nextNodeId: null, waitingForInput: false, paused: true };
    if (sent === false) return { nextNodeId: null, waitingForInput: false, error: "Envio de mídia bloqueado ou URL ausente" };
    return hasPostback(actions)
      ? { nextNodeId: null, waitingForInput: true }
      : { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  audio: async ({ node, run, contact, account }) => {
    const limited = await checkRateLimitOrSchedule(node, contact, account);
    if (limited) return limited;

    const actions = await toButtonActions(node.options, account, run, node.id);
    const sent = await (node.assetId ? sendStoredMedia(account, contact, "audio", String(node.assetId), actions) : sendMediaMessage(account, contact, "audio", String(node.url ?? ""), actions));
    if (sent === "paused") return { nextNodeId: null, waitingForInput: false, paused: true };
    if (sent === false) return { nextNodeId: null, waitingForInput: false, error: "Envio de mídia bloqueado ou URL ausente" };
    return hasPostback(actions)
      ? { nextNodeId: null, waitingForInput: true }
      : { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  video: async ({ node, run, contact, account }) => {
    const limited = await checkRateLimitOrSchedule(node, contact, account);
    if (limited) return limited;

    const actions = await toButtonActions(node.options, account, run, node.id);
    const sent = await (node.assetId ? sendStoredMedia(account, contact, "video", String(node.assetId), actions) : sendMediaMessage(account, contact, "video", String(node.url ?? ""), actions));
    if (sent === "paused") return { nextNodeId: null, waitingForInput: false, paused: true };
    if (sent === false) return { nextNodeId: null, waitingForInput: false, error: "Envio de mídia bloqueado ou URL ausente" };
    return hasPostback(actions)
      ? { nextNodeId: null, waitingForInput: true }
      : { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  router: async ({ node, contact }) => ({
    ...selectRoute(node as unknown as RouterConfig, (contact.attributes ?? {}) as Record<string, unknown>, contact.tags),
    waitingForInput: false,
  }),
  delay: async ({ node }) => {
    // RNF01: a janela de 24h é checada de novo no `send*` do node seguinte
    // quando o flow_run retoma (ver services/instagram.ts) — o delay em si só
    // agenda a retomada, não manda mensagem nenhuma.
    const amount = Number(node.duration ?? 1);
    const unit = String(node.unit ?? "minutes");
    const msPerUnit = { seconds: 1_000, minutes: 60_000, hours: 3_600_000 }[unit] ?? 60_000;
    return {
      nextNodeId: (node.next as string) ?? null,
      waitingForInput: false,
      delayMs: Math.max(1, amount) * msPerUnit,
    };
  },

  condition: async ({ node, contact }) => {
    const field = String(node.field ?? "");
    const value = (contact.attributes as Record<string, unknown>)[field];
    const rules = Array.isArray(node.rules) && node.rules.length ? node.rules : [{ field, operator: node.operator, equals: node.equals }];
    const results = rules.map((rule) => matchesRule(rule, contact.attributes as Record<string, unknown>, contact.tags));
    const matches = node.combinator === "or" ? results.some(Boolean) : results.every(Boolean);
    const next = matches ? (node.thenNext as string) : (node.elseNext as string);
    return { nextNodeId: next ?? null, waitingForInput: false };
  },

  capture: async ({ node, run, contact, account, resumeInput, privateReply }) => {
    if (resumeInput === undefined) {
      const limited = await checkRateLimitOrSchedule(node, contact, account);
      if (limited) return limited;

      if (await sendText(account, contact, interpolate(String(node.prompt ?? ""), contact), [], privateReply) === false) return { nextNodeId: null, waitingForInput: false, error: "Envio bloqueado: janela privada fechada" };
      return { nextNodeId: null, waitingForInput: true };
    }

    const field = String(node.field ?? "value");
    const validation = validateCapture(resumeInput, String(node.validation ?? "text"), Array.isArray(node.choices) ? node.choices as string[] : []);
    if (!validation.valid) {
      const context = (run.context ?? {}) as Record<string, any>;
      const attempts = Number(context.captureAttempts?.[node.id] ?? 0) + 1;
      await prisma.flowRun.update({ where: { id: run.id }, data: { context: { ...context, captureAttempts: { ...context.captureAttempts, [node.id]: attempts } } } });
      if (attempts >= Math.max(1, Number(node.maxAttempts ?? 3))) {
        return node.invalidNext ? { nextNodeId: String(node.invalidNext), waitingForInput: false } : { nextNodeId: null, waitingForInput: false, error: "Limite de respostas inválidas atingido" };
      }
      await sendText(account, contact, String(node.invalidMessage ?? "Não consegui validar. Confira o formato e responda novamente."), []);
      return { nextNodeId: null, waitingForInput: true };
    }
    await prisma.contact.update({
      where: { id: contact.id },
      data: { attributes: { ...(contact.attributes as object), [field]: validation.value } },
    });
    return { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  tag: async ({ node, contact }) => {
    const tag = String(node.tag ?? "");
    await prisma.contact.update({
      where: { id: contact.id },
      data: { tags: node.operation === "remove" ? contact.tags.filter((item) => item !== tag) : [...new Set([...contact.tags, tag].filter(Boolean))] },
    });
    return { nextNodeId: (node.next as string) ?? null, waitingForInput: false };
  },

  webhook: async ({ node, run, contact, account }) => {
    const url = String(node.url ?? "");
    if (!url) return { nextNodeId: (node.errorNext as string) ?? null, waitingForInput: false, ...(!node.errorNext ? { error: "Webhook sem URL configurada" } : {}) };

    try {
      const headers: Record<string, string> = { "Idempotency-Key": `${run.id}:${node.id}` };
      if (node.credentialId) {
        const credential = await prisma.webhookCredential.findFirst({ where: { id: String(node.credentialId), workspaceId: account.workspaceId } });
        if (!credential) throw new Error("Credencial de webhook não encontrada neste workspace");
        headers.Authorization = `Bearer ${decryptCredential(credential.token)}`;
      }
      let response: { status: number; body: string } | undefined;
      for (let attempt = 0; attempt < (node.idempotent === true ? 3 : 1); attempt++) {
        response = await postWebhook(url, { nodeId: node.id, contactId: contact.id, attributes: contact.attributes }, headers);
        if (response.status !== 429 && response.status < 500) break;
        if (node.idempotent === true && attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
      if (!response || response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response?.status ?? 0}`);
      if (Array.isArray(node.responseMappings) && node.responseMappings.length) {
        const body = JSON.parse(response.body);
        const attributes = { ...(contact.attributes as object) } as Record<string, unknown>;
        for (const mapping of node.responseMappings as { source: string; target: string }[]) {
          if (!mapping.target || ["__proto__", "constructor", "prototype"].includes(mapping.target)) continue;
          const value = mapping.source.split(".").reduce((obj: any, key: string) => obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined, body);
          if (value !== undefined && value !== null) attributes[mapping.target] = value;
        }
        await prisma.contact.update({ where: { id: contact.id }, data: { attributes: attributes as any } });
      }
      await prisma.message.create({
        data: {
          contactId: contact.id,
          direction: "integration",
          content: `[webhook] ${node.id}`,
          status: "ok",
          reason: `HTTP ${response.status}`,
        },
      });
    } catch (err) {
      await prisma.message.create({
        data: {
          contactId: contact.id,
          direction: "integration",
          content: `[webhook] ${node.id}`,
          status: "failed",
          reason: /^HTTP \d+$/.test((err as Error).message) ? (err as Error).message : "Falha no webhook: conexão, configuração ou resposta inválida",
        },
      });
      return { nextNodeId: (node.errorNext as string) ?? null, waitingForInput: false, ...(!node.errorNext ? { error: "Integração falhou; consulte o diagnóstico" } : {}) };
    }
    return { nextNodeId: (node.successNext as string) ?? (node.next as string) ?? null, waitingForInput: false };
  },

  end: async ({ node, contact }) => {
    if (node.handoff === true) await prisma.contact.update({ where: { id: contact.id }, data: { automationPaused: true } });
    return { nextNodeId: null, waitingForInput: false };
  },
};

async function toButtonActions(options: unknown, account: InstagramAccount, run: FlowRun, nodeId: string): Promise<ButtonAction[]> {
  const list = (options as ButtonOption[] | undefined) ?? [];
  if (list.some(option => option.followGate && !option.next)) throw new Error("O botão de confirmação de seguidor está sem destino. Conecte Já sigo ao próximo bloco no editor.");
  const resolved = await Promise.all(
    list
      .filter((o) => o.label && (o.next || o.url || o.trackedLinkId || o.followProfile))
      .map(async (o): Promise<ButtonAction | null> => {
        if (o.followProfile) {
          if (!/^[a-zA-Z0-9_.]{1,30}$/.test(account.igUsername)) throw new Error("Atualize o nome de usuário da conta antes de usar Quero seguir");
          return { type: "url", title: o.label, url: `https://www.instagram.com/${encodeURIComponent(account.igUsername)}/` };
        }
        if (o.trackedLinkId) {
          const link = await prisma.trackedLink.findFirst({
            where: { id: o.trackedLinkId, workspaceId: account.workspaceId },
          });
          if (!link) return null; // link apagado, ou de outro workspace — ignora o botão
          return { type: "url", title: o.label, url: `${env.PUBLIC_API_URL}/r/${link.code}${run.id ? `?a=${createLinkAttribution(link.id, run.id)}` : ""}` };
        }
        return o.url
          ? { type: "url", title: o.label, url: o.url }
          : { type: "next", title: o.label, payload: (run.context as Record<string, unknown> | undefined)?.postbackVersion === 1 ? `df:${JSON.stringify([run.id, nodeId, o.next])}` : o.next as string };
      }),
  );
  return resolved.filter((action): action is ButtonAction => action !== null);
}

function hasPostback(actions: ButtonAction[]): boolean {
  return actions.some((a) => a.type === "next");
}
