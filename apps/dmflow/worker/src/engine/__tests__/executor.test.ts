import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@dmflow/db", () => {
  const prisma = { flowStep: { upsert: vi.fn(async () => ({ id: "step-1" })), update: vi.fn() }, contact: { findUniqueOrThrow: vi.fn() }, flowRun: { findUniqueOrThrow: vi.fn(), update: vi.fn() }, zernioConnection: { findUnique: vi.fn() } };
  return { getPrisma: () => prisma };
});

vi.mock("../../lib/queue", () => ({ flowResumeQueue: { add: vi.fn() } }));

vi.mock("../node-handlers", () => ({
  nodeHandlers: { router: vi.fn(), capture: vi.fn(), tag: vi.fn(), condition: vi.fn(), delay: vi.fn(), message: vi.fn(), end: vi.fn() },
}));

import { getPrisma } from "@dmflow/db";
import { flowResumeQueue } from "../../lib/queue";
import { nodeHandlers } from "../node-handlers";
import { advanceFlowRun } from "../executor";
import { selectRoute } from "@dmflow/flow-core";

function mockRun(currentNode: string) {
  const prisma = getPrisma() as any;
  prisma.contact.findUniqueOrThrow.mockResolvedValue({ id: "contact-1", instagramAccount: { id: "account-1" } });
  prisma.flowRun.findUniqueOrThrow.mockResolvedValue({
    id: "run-1",
    currentNode,
    context: {},
    contact: { id: "contact-1", igsid: "IGSID1", instagramAccount: { id: "account-1", igUserId: "OWN_IG_USER_ID" } },
    flow: {
      definition: {
        start: "n1",
        nodes: [
          { id: "n1", type: "delay" },
          { id: "n2", type: "message" },
          { id: "n3", type: "end" },
        ],
      },
    },
  });
  return prisma;
}

describe("advanceFlowRun — pausa/retomada agendada (RF05, node delay)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("node delay: marca o flow_run como 'scheduled' no próximo node e agenda a retomada, sem executar o próximo node agora", async () => {
    const prisma = mockRun("n1");
    vi.mocked(nodeHandlers.delay).mockResolvedValue({ nextNodeId: "n2", waitingForInput: false, delayMs: 60_000 });

    await advanceFlowRun("run-1");

    expect(prisma.flowRun.update).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n2", status: "scheduled" },
    });
    expect(flowResumeQueue.add).toHaveBeenCalledWith("resume", { flowRunId: "run-1" }, { delay: 60_000 });
    expect(nodeHandlers.message).not.toHaveBeenCalled();
  });

  it("draft protegido não executa nem agenda blocos", async () => {
    const prisma = mockRun("n1");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, flow: { ...original.flow, state: "draft" } });
    await advanceFlowRun("run-1");
    expect(nodeHandlers.delay).not.toHaveBeenCalled();
    expect(flowResumeQueue.add).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).toHaveBeenLastCalledWith({ where: { id: "run-1" }, data: { status: "paused" } });
  });
  it.each(["capture", "tag"] as const)("%s antes do router usa dados recém-salvos e registra só o ID da rota", async type => {
    const prisma = mockRun("n1");
    const original = await prisma.flowRun.findUniqueOrThrow();
    let contact = { ...original.contact, attributes: {}, tags: [] as string[] };
    const route = { id: "chosen", name: "Escolhida", mode: "and", conditions: [{ field: "interest", dataType: "text", operator: "equals", value: "X" }, { dataType: "tag", operator: "has_tag", value: "VIP" }], next: "yes" };
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, flow: { definition: { start: "n1", nodes: [{ id: "n1", type }, { id: "n2", type: "router", routes: [route, { ...route, id: "second", next: "no" }], defaultNext: "no" }, { id: "yes", type: "end" }, { id: "no", type: "end" }] } } });
    prisma.contact.findUniqueOrThrow.mockImplementation(async () => contact);
    vi.mocked(nodeHandlers[type]).mockImplementation(async () => { contact = { ...contact, attributes: { interest: "X" }, tags: ["VIP"] }; return { nextNodeId: "n2", waitingForInput: false }; });
    vi.mocked(nodeHandlers.router).mockImplementation(async ({ node, contact }) => ({ ...selectRoute(node as any, contact.attributes as any, contact.tags), waitingForInput: false }));
    vi.mocked(nodeHandlers.end).mockResolvedValue({ nextNodeId: null, waitingForInput: false });
    await advanceFlowRun("run-1", { capturedText: "X" });
    expect(nodeHandlers.end).toHaveBeenCalledOnce();
    expect(nodeHandlers.end).toHaveBeenCalledWith(expect.objectContaining({ node: expect.objectContaining({ id: "yes" }) }));
    expect(prisma.flowRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ context: expect.objectContaining({ selectedRoutes: { n2: "chosen" } }) }) }));
  });

  it("resumeNodeId (ex: retry de rate limit) tem prioridade sobre nextNodeId", async () => {
    const prisma = mockRun("n2");
    vi.mocked(nodeHandlers.message).mockResolvedValue({
      nextNodeId: null,
      waitingForInput: false,
      delayMs: 3_600_000,
      resumeNodeId: "n2",
    });

    await advanceFlowRun("run-1");

    expect(prisma.flowRun.update).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n2", status: "scheduled" },
    });
    expect(flowResumeQueue.add).toHaveBeenCalledWith("resume", { flowRunId: "run-1" }, { delay: 3_600_000 });
  });

  it("delayMs sem nextNodeId nem resumeNodeId: encerra o flow_run em vez de travar pra sempre", async () => {
    const prisma = mockRun("n1");
    vi.mocked(nodeHandlers.delay).mockResolvedValue({ nextNodeId: null, waitingForInput: false, delayMs: 5_000 });

    await advanceFlowRun("run-1");

    expect(prisma.flowRun.update).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n1", status: "done" },
    });
    expect(flowResumeQueue.add).not.toHaveBeenCalled();
  });

  it("node sem delayMs continua o loop normalmente até o end", async () => {
    const prisma = mockRun("n2");
    vi.mocked(nodeHandlers.message).mockResolvedValue({ nextNodeId: "n3", waitingForInput: false });
    vi.mocked(nodeHandlers.end).mockResolvedValue({ nextNodeId: null, waitingForInput: false });

    await advanceFlowRun("run-1");

    expect(flowResumeQueue.add).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).toHaveBeenLastCalledWith({
      where: { id: "run-1" },
      data: { currentNode: "n3", status: "done" },
    });
  });

  it("após private reply Zernio espera a primeira DM antes do próximo node", async () => {
    const prisma = mockRun("n1");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({
      ...original,
      context: { originCommentId: "comment-1", originPostId: "post-1", pendingPrivateReply: true },
      flow: { definition: { nodes: [{ id: "n1", type: "message", text: "Oi" }, { id: "n2", type: "message" }] } },
    });
    prisma.zernioConnection.findUnique.mockResolvedValue({ id: "connection-1" });
    vi.mocked(nodeHandlers.message).mockResolvedValue({ nextNodeId: "n2", waitingForInput: false });

    await advanceFlowRun("run-1");

    expect(prisma.flowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: expect.objectContaining({ currentNode: "n2", status: "waiting", context: expect.objectContaining({ awaitingPrivateReplyResponse: true }) }) });
    expect(nodeHandlers.message).toHaveBeenCalledTimes(1);
  });

  it.each(["capture", "tag"] as const)("%s: próximos blocos recebem os dados recém-persistidos", async (type) => {
    const prisma = mockRun("n1");
    const original = await prisma.flowRun.findUniqueOrThrow();
    const updated = { ...original.contact, attributes: { budget: "5000" }, tags: ["qualificado"] };
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({
      ...original,
      flow: { definition: { nodes: [{ id: "n1", type }, { id: "n2", type: "condition" }, { id: "n3", type: "message" }] } },
    });
    prisma.contact.findUniqueOrThrow.mockResolvedValue(updated);
    vi.mocked(nodeHandlers[type]).mockResolvedValue({ nextNodeId: "n2", waitingForInput: false });
    vi.mocked(nodeHandlers.condition).mockImplementation(async ({ contact }) => ({ nextNodeId: (contact.attributes as any).budget === "5000" ? "n3" : null, waitingForInput: false }));
    vi.mocked(nodeHandlers.message).mockResolvedValue({ nextNodeId: null, waitingForInput: false });

    await advanceFlowRun("run-1", { capturedText: "5000" });

    expect(prisma.contact.findUniqueOrThrow).toHaveBeenCalledWith({ where: { id: "contact-1" }, include: { instagramAccount: true } });
    expect(nodeHandlers.message).toHaveBeenCalledWith(expect.objectContaining({ contact: updated }));
  });

  it("captura aguardando resposta não recarrega nem executa o próximo bloco", async () => {
    const prisma = mockRun("n1");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, flow: { definition: { nodes: [{ id: "n1", type: "capture" }] } } });
    vi.mocked(nodeHandlers.capture).mockResolvedValue({ nextNodeId: null, waitingForInput: true });
    await advanceFlowRun("run-1");
    expect(prisma.contact.findUniqueOrThrow).toHaveBeenCalledTimes(1);
    expect(prisma.flowRun.update).toHaveBeenLastCalledWith({ where: { id: "run-1" }, data: { currentNode: "n1", status: "waiting" } });
  });

  it("preserva o snapshot da execução após edição do fluxo", async () => {
    const prisma = mockRun("n2");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, context: { definitionSnapshot: { nodes: [{ id: "n2", type: "message", text: "Versão original" }] } }, flow: { definition: { nodes: [{ id: "n2", type: "message", text: "Versão editada" }] } } });
    vi.mocked(nodeHandlers.message).mockResolvedValue({ nextNodeId: null, waitingForInput: false });
    await advanceFlowRun("run-1");
    expect(nodeHandlers.message).toHaveBeenCalledWith(expect.objectContaining({ node: expect.objectContaining({ text: "Versão original" }) }));
  });
  it("primeira resposta privada abre a próxima captura sem salvá-la como resposta de pergunta ainda não enviada", async () => {
    const prisma = mockRun("n2");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, context: { awaitingPrivateReplyResponse: true }, flow: { definition: { nodes: [{ id: "n2", type: "capture", prompt: "Qual seu email?" }] } } });
    vi.mocked(nodeHandlers.capture).mockResolvedValue({ nextNodeId: null, waitingForInput: true });
    await advanceFlowRun("run-1", { capturedText: "SIM" });
    expect(nodeHandlers.capture).toHaveBeenCalledWith(expect.objectContaining({ resumeInput: undefined }));
  });

  it("job retomado com atendimento humano não executa nenhum bloco", async () => {
    const prisma = mockRun("n2");
    const original = await prisma.flowRun.findUniqueOrThrow();
    prisma.flowRun.findUniqueOrThrow.mockResolvedValue({ ...original, status: "running", contact: { ...original.contact, automationPaused: true } });
    await advanceFlowRun("run-1");
    expect(nodeHandlers.message).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: { status: "paused" } });
  });

  it("pausa antes do próximo bloco se humano assumir durante a execução", async () => {
    const prisma = mockRun("n2");
    prisma.contact.findUniqueOrThrow.mockResolvedValue({ id: "contact-1", automationPaused: true });
    await advanceFlowRun("run-1");
    expect(nodeHandlers.message).not.toHaveBeenCalled();
    expect(prisma.flowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: { currentNode: "n2", status: "paused" } });
  });
  it("pausa solicitada pelo envio de mídia preserva a etapa para devolução explícita", async () => {
    const prisma = mockRun("n2");
    vi.mocked(nodeHandlers.message).mockResolvedValue({ nextNodeId: null, waitingForInput: false, paused: true });
    await advanceFlowRun("run-1");
    expect(prisma.flowRun.update).toHaveBeenLastCalledWith({ where: { id: "run-1" }, data: { currentNode: "n2", status: "paused" } });
    expect(prisma.flowStep.update).toHaveBeenLastCalledWith({ where: { id: "step-1" }, data: { status: "paused" } });
  });
});
