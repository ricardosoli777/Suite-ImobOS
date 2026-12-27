import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../contact-lock", () => ({ withContactLock: async (_account: string, _sender: string, work: () => Promise<unknown>) => work() }));

vi.mock("@dmflow/db", () => {
  const prisma = {
    contact: { upsert: vi.fn(), update: vi.fn() },
    message: { create: vi.fn() },
    postTrigger: { findMany: vi.fn(), update: vi.fn() },
    flowRun: { findFirst: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
    flow: { findUniqueOrThrow: vi.fn() },
  };
  return { getPrisma: () => prisma };
});

vi.mock("../executor", () => ({ advanceFlowRun: vi.fn() }));

vi.mock("../../services/instagram", () => ({
  fetchInstagramProfile: vi.fn(async () => null),
  interpolate: vi.fn((text: string) => text),
  sendPublicCommentReply: vi.fn(),
  sendDirectMessage: vi.fn(),
  checkFollowStatus: vi.fn(async () => true),
}));

import { getPrisma } from "@dmflow/db";
import { checkFollowStatus, sendDirectMessage } from "../../services/instagram";
import { resolveEvent } from "../resolve-event";

const account = { id: "account-1", workspaceId: "workspace-1", igUserId: "OWN_IG_USER_ID" } as any;

describe("resolveEvent — filtro de auto-comentário (RF13)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ignora comentário feito pela própria conta conectada, sem criar contact", async () => {
    const prisma = getPrisma() as any;

    await resolveEvent(
      {
        kind: "comment",
        postId: "post-1",
        commentId: "comment-1",
        fromIgsid: "OWN_IG_USER_ID",
        fromName: "minha_conta",
        text: "testando meu próprio post",
      },
      account,
    );

    expect(prisma.contact.upsert).not.toHaveBeenCalled();
    expect(prisma.postTrigger.findMany).not.toHaveBeenCalled();
  });

  it("processa normalmente um comentário de outra pessoa", async () => {
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({
      id: "contact-1",
      igsid: "OTHER_IGSID",
      name: "Fulano",
      username: "fulano",
    });
    prisma.postTrigger.findMany.mockResolvedValue([]);

    await resolveEvent(
      {
        kind: "comment",
        postId: "post-1",
        commentId: "comment-2",
        fromIgsid: "OTHER_IGSID",
        fromName: "fulano",
        text: "quero o link",
      },
      account,
    );

    expect(prisma.contact.upsert).toHaveBeenCalledTimes(1);
    const saved = prisma.contact.upsert.mock.calls[0][0];
    expect(saved.update).not.toHaveProperty("lastPrivateInboundAt");
    expect(saved.create.lastPrivateInboundAt).toBeNull();
    expect(saved.create.lastInboundAt).toBeInstanceOf(Date);
    expect(prisma.message.create).toHaveBeenCalledTimes(1);
  });

  it.each(["message", "postback"] as const)("%s renova a janela de mensagens privadas", async (kind) => {
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({ id: "contact-1", igsid: "OTHER_IGSID", name: "Fulano", username: "fulano" });
    prisma.flowRun.findFirst.mockResolvedValue(null);
    prisma.postTrigger.findMany.mockResolvedValue([]);
    await resolveEvent({ kind, fromIgsid: "OTHER_IGSID", text: "oi" }, account);
    const saved = prisma.contact.upsert.mock.calls[0][0];
    expect(saved.update.lastInboundAt).toBeInstanceOf(Date);
    expect(saved.create.lastInboundAt).toEqual(saved.update.lastInboundAt);
  });
});

describe("entradas por DM e prioridade da resposta padrão", () => {
  it("clique de campanha guarda atribuição sem renovar janela nem iniciar fluxo", async () => {
    const prisma = getPrisma() as any;
    await resolveEvent({ kind: "referral", fromIgsid: "sender", text: "[Origem]", referral: { ref: "oferta" } }, account);
    expect(prisma.contact.upsert.mock.calls[0][0].update).not.toHaveProperty("lastPrivateInboundAt");
    expect(prisma.contact.update).toHaveBeenCalledWith(expect.objectContaining({ data: { attributes: expect.objectContaining({ pending_referral: { ref: "oferta" } }) } }));
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
  });
  it.each([
    [{ storyId: "story-1" }, { id: "story", type: "story_reply", keyword: null, flowId: "flow" }],
    [{ referral: { ref: "oferta" } }, { id: "campaign", type: "referral", keyword: "oferta", flowId: "flow" }],
  ])("mensagem contextual escolhe gatilho próprio", async (context, trigger) => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([trigger]);
    await resolveEvent({ kind: "message", fromIgsid: "sender", text: "oi", ...context }, account);
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: trigger.id }) }));
  });
  beforeEach(() => {
    vi.resetAllMocks();
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({ id: "contact-1", igsid: "sender", username: "pessoa", attributes: { preserved: "value" } });
    prisma.flowRun.findFirst.mockResolvedValue(null);
    prisma.flow.findUniqueOrThrow.mockResolvedValue({ id: "flow", state: "ready", definition: { start: "hello", nodes: [] } });
    prisma.flowRun.create.mockResolvedValue({ id: "new-run" });
  });
  it("palavra-chave tem prioridade sobre DM livre, mesmo se o padrão vier antes", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([{ id: "default", type: "dm_default", flowId: "flow" }, { id: "keyword", type: "dm_keyword", keyword: "preço", flowId: "flow" }]);
    await resolveEvent({ kind: "message", fromIgsid: "sender", text: "Quero saber o PREÇO" }, account);
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: "keyword" }) }));
    expect(prisma.contact.update).toHaveBeenCalledWith(expect.objectContaining({ data: { attributes: { preserved: "value", last_message: "Quero saber o PREÇO" } } }));
  });
  it("usa DM livre quando nenhuma palavra corresponde", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([{ id: "keyword", type: "dm_keyword", keyword: "preço", flowId: "flow" }, { id: "default", type: "dm_default", flowId: "flow" }]);
    await resolveEvent({ kind: "message", fromIgsid: "sender", text: "Boa tarde" }, account);
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: "default" }) }));
  });
  it("não trata palavra-chave vazia como correspondência universal", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([{ id: "empty", type: "dm_keyword", keyword: "", flowId: "flow" }]);
    await resolveEvent({ kind: "message", fromIgsid: "sender", text: "Olá" }, account);
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
  });
  it("não inicia resposta padrão em cima de uma conversa ativa", async () => {
    const prisma = getPrisma() as any;
    prisma.flowRun.findFirst.mockResolvedValue({ id: "active", status: "waiting" });
    await resolveEvent({ kind: "message", fromIgsid: "sender", text: "Minha resposta" }, account);
    expect(prisma.postTrigger.findMany).not.toHaveBeenCalled();
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
  });
});

describe("advanceToButtonTarget — follow gate (RF15)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockWaitingRun(options: Array<{ label: string; next?: string; followGate?: boolean }>) {
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({
      id: "contact-1",
      igsid: "OTHER_IGSID",
      name: "Fulano",
      username: "fulano",
    });
    prisma.flowRun.findFirst.mockResolvedValue({ id: "run-1", contactId: "contact-1", status: "waiting" });
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({
      id: "run-1",
      currentNode: "n1",
      contact: { id: "contact-1", igsid: "OTHER_IGSID" },
      flow: { definition: { nodes: [{ id: "n1", type: "buttons", options }, { id: "n2", type: "end" }] } },
    });
    return prisma;
  }

  it("botão com followGate e contato ainda não seguindo: reenvia o prompt sem avançar currentNode", async () => {
    vi.mocked(checkFollowStatus).mockResolvedValue(false);
    const prisma = mockWaitingRun([{ label: "Quero o link", next: "n2", followGate: true }]);

    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: "n2" }, account);

    expect(prisma.flowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: { status: "running" } });
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "follow_gate_pending" }) }),
    );
  });

  it("botão com followGate e contato já seguindo: avança normalmente pro next", async () => {
    vi.mocked(checkFollowStatus).mockResolvedValue(true);
    const prisma = mockWaitingRun([{ label: "Quero o link", next: "n2", followGate: true }]);

    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: "n2" }, account);

    expect(prisma.flowRun.update).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n2", status: "running" },
    });
  });

  it("botão sem followGate avança direto, sem checar follow status", async () => {
    const prisma = mockWaitingRun([{ label: "Quero o link", next: "n2" }]);

    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: "n2" }, account);

    expect(checkFollowStatus).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n2", status: "running" },
    });
  });

  it("ignora destino que não pertence aos botões da etapa atual", async () => {
    const prisma = mockWaitingRun([{ label: "Continuar", next: "n2" }]);
    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: "outro-node" }, account);
    expect(prisma.flowRun.update).not.toHaveBeenCalled();
  });

  it.each([['run-antiga', 'n1', 'n2'], ['run-1', 'node-antigo', 'n2']])("ignora botão de outra execução/etapa: %s %s", async (runId, nodeId, target) => {
    const prisma = mockWaitingRun([{ label: "Continuar", next: "n2" }]);
    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: `df:${JSON.stringify([runId, nodeId, target])}` }, account);
    expect(prisma.flowRun.update).not.toHaveBeenCalled();
  });

  it("aceita botão vinculado à execução e etapa atuais", async () => {
    const prisma = mockWaitingRun([{ label: "Continuar", next: "n2" }]);
    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: 'df:["run-1","n1","n2"]' }, account);
    expect(prisma.flowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: { currentNode: "n2", status: "running" } });
  });
  it("estado desconhecido explica como confirmar e não libera conteúdo", async () => {
    const prisma = mockWaitingRun([{ label: "Já sigo", next: "n2", followGate: true }]);
    vi.mocked(checkFollowStatus).mockRejectedValueOnce(new Error("unknown"));
    await resolveEvent({ kind: "postback", fromIgsid: "OTHER_IGSID", text: "n2" }, account);
    expect(prisma.flowRun.update).not.toHaveBeenCalled();
    expect(sendDirectMessage).toHaveBeenCalledWith(account, expect.anything(), expect.stringContaining("Ainda não consegui confirmar"));
  });
});

describe("comentários em Live e anúncio", () => {
  const comment = (extra: object = {}) => ({ kind: "comment" as const, postId: "post-1", commentId: "c-1", fromIgsid: "sender", text: "Quero o link", ...extra });
  beforeEach(() => {
    vi.resetAllMocks();
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({ id: "contact-1", igsid: "sender", username: "pessoa" });
    prisma.flowRun.findFirst.mockResolvedValue(null);
    prisma.flow.findUniqueOrThrow.mockResolvedValue({ id: "flow", state: "ready", definition: { start: "hello", nodes: [] } });
    prisma.flowRun.create.mockResolvedValue({ id: "new-run" });
  });
  const queries = () => (getPrisma() as any).postTrigger.findMany.mock.calls.map((call: any[]) => call[0].where.type);

  it("comentário comum não consulta gatilhos de Live nem de anúncio", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([]);
    await resolveEvent(comment(), account);
    expect(queries()).toEqual(["comment"]);
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
  });
  it("gatilho do post continua tendo prioridade sobre Live e anúncio", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValueOnce([{ id: "post-trigger", type: "comment", postId: "post-1", flowId: "flow" }]);
    await resolveEvent(comment({ isLive: true, adId: "ad-1" }), account);
    expect(prisma.postTrigger.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: "post-trigger" }) }));
  });
  it("comentário em Live usa o gatilho de Live quando o post não tem gatilho", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "live", type: "live_comment", keyword: null, flowId: "flow" }]);
    await resolveEvent(comment({ isLive: true }), account);
    expect(prisma.postTrigger.findMany.mock.calls[1][0].where.type).toEqual({ in: ["live_comment"] });
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: "live", context: expect.objectContaining({ pendingPrivateReply: true, originCommentId: "c-1" }) }) }));
  });
  it("palavra-chave vence 'qualquer comentário' e não casa vazio como universal", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: "any", type: "ad_comment", keyword: null, flowId: "flow" },
      { id: "blank", type: "ad_comment", keyword: "  ", flowId: "flow" },
      { id: "keyword", type: "ad_comment", keyword: "LINK", flowId: "flow" },
    ]);
    await resolveEvent(comment({ adId: "ad-1" }), account);
    expect(prisma.flowRun.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ triggerId: "keyword" }) }));
  });
  it("sem palavra correspondente nem gatilho geral, não dispara", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "keyword", type: "ad_comment", keyword: "preço", flowId: "flow" }]);
    await resolveEvent(comment({ adId: "ad-1" }), account);
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
  });
});

describe("menção em Story", () => {
  const mention = { kind: "story_mention" as const, fromIgsid: "sender", text: "[Menção em Story]" };
  beforeEach(() => {
    vi.resetAllMocks();
    const prisma = getPrisma() as any;
    prisma.contact.upsert.mockResolvedValue({ id: "contact-1", igsid: "sender", username: "pessoa" });
    prisma.flowRun.findFirst.mockResolvedValue(null);
    prisma.flow.findUniqueOrThrow.mockResolvedValue({ id: "flow", state: "ready", definition: { start: "hello", nodes: [] } });
    prisma.flowRun.create.mockResolvedValue({ id: "new-run" });
  });
  it("inicia o gatilho de menção, por DM e renovando a janela privada", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([{ id: "story", type: "story_mention", flowId: "flow" }]);
    await resolveEvent(mention, account);
    expect(prisma.postTrigger.findMany.mock.calls[0][0].where.type).toBe("story_mention");
    const saved = prisma.contact.upsert.mock.calls[0][0];
    expect(saved.update.lastPrivateInboundAt).toBeInstanceOf(Date);
    const created = prisma.flowRun.create.mock.calls[0][0].data;
    expect(created.triggerId).toBe("story");
    expect(created.context).not.toHaveProperty("pendingPrivateReply");
  });
  it("não usa a resposta padrão de DM nem altera last_message", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([]);
    await resolveEvent(mention, account);
    expect(prisma.postTrigger.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
    expect(prisma.contact.update).not.toHaveBeenCalled();
  });
  it("não interrompe nem alimenta uma conversa em andamento", async () => {
    const prisma = getPrisma() as any;
    prisma.flowRun.findFirst.mockResolvedValue({ id: "active", status: "waiting" });
    await resolveEvent(mention, account);
    expect(prisma.postTrigger.findMany).not.toHaveBeenCalled();
    expect(prisma.flowRun.create).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).not.toHaveBeenCalled();
  });
  it("gatilho específico da conta vence o geral", async () => {
    const prisma = getPrisma() as any;
    prisma.postTrigger.findMany.mockResolvedValue([{ id: "z-general", type: "story_mention", flowId: "flow", instagramAccountId: null }, { id: "a-specific", type: "story_mention", flowId: "flow", instagramAccountId: "account-1" }]);
    await resolveEvent(mention, account);
    expect(prisma.flowRun.create.mock.calls[0][0].data.triggerId).toBe("a-specific");
  });
});
