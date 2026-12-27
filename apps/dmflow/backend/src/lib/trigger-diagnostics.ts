import { getInstagramAccount } from "@dmflow/db";
import { prisma } from "./prisma";
import { checkEventQueue } from "./queue-health";
import { checkZernioAccountStatus } from "./zernio-status";
import { flowDefinitionSchema } from "../routes/flows";

export async function diagnoseTrigger(trigger: {
  workspaceId: string; instagramAccountId: string | null; flowId: string;
  active: boolean; type: string; keyword: string | null; postId: string | null;
}) {
  const checks: Array<{ id: string; label: string; ok: boolean; detail: string }> = [];
  const check = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail });
  check("active", "Automação ativa", trigger.active, trigger.active ? "Ativa" : "A automação está pausada");
  const configured = ["dm_default", "live_comment", "ad_comment", "story_mention", "story_reply"].includes(trigger.type) || (trigger.type === "comment" ? Boolean(trigger.postId) : Boolean(trigger.keyword?.trim()));
  check("trigger", "Condição de entrada", configured, configured ? "Entrada configurada" : "Selecione o post ou informe a palavra-chave");
  const flow = await prisma.flow.findUnique({ where: { id: trigger.flowId } });
  const definition = flowDefinitionSchema.safeParse(flow?.definition);
  let flowError = !flow || flow.workspaceId !== trigger.workspaceId ? "Fluxo não encontrado neste workspace"
    : !definition.success ? definition.error.issues.map((issue) => issue.message).join("; ") : "";
  const first = definition.success ? definition.data.nodes.find((node) => node.id === definition.data.start) : undefined;
  if (!flowError && first?.type === "end") flowError = "O fluxo termina imediatamente; adicione uma mensagem inicial";
  if (!flowError && first?.type === "message" && (typeof first.text !== "string" || !first.text.trim())) flowError = "A mensagem inicial está vazia";
  check("flow", "Fluxo válido", !flowError, flowError || "Fluxo salvo com início e conexões válidas");

  // Não escolher silenciosamente uma conta em automações legadas ambíguas.
  const candidates = trigger.instagramAccountId ? [{ id: trigger.instagramAccountId }]
    : await prisma.instagramAccount.findMany({ where: { workspaceId: trigger.workspaceId }, select: { id: true } });
  const account = candidates.length === 1 ? await getInstagramAccount(candidates[0].id) : null;
  const validAccount = account?.workspaceId === trigger.workspaceId;
  check("account", "Conta Instagram", Boolean(validAccount), validAccount ? "Conta identificada" : "Selecione uma conta Instagram desta automação");
  if (account && validAccount) {
    const connection = await prisma.zernioConnection.findUnique({ where: { instagramAccountId: account.id } });
    const status = connection ? await checkZernioAccountStatus(connection)
      : { connected: false, error: "Conecte esta conta pelo Zernio em Configurações" };
    check("connection", "Conexão Zernio", status.connected, status.error ?? "Conexão validada no provedor");
    if (connection && ["comment", "live_comment", "ad_comment"].includes(trigger.type)) {
      const compatible = first?.type === "message" && !(Array.isArray(first.options) && first.options.length);
      check("comment-flow", "Resposta ao comentário", compatible, compatible ? "Primeira resposta é texto simples" : "No Zernio, o fluxo de comentário deve começar com uma mensagem sem botões");
    }
  }
  const queue = await checkEventQueue();
  check("queue", "Fila de eventos", queue.connected, queue.error ?? "Fila acessível");
  check("worker", "Processador de automações", queue.connected && queue.workerCount > 0,
    queue.workerCount > 0 ? `${queue.workerCount} processador(es) detectado(s)` : "Nenhum processador de eventos detectado");
  return {
    ok: checks.every((item) => item.ok), checkedAt: new Date().toISOString(), checks,
    deliveryVerified: false,
    message: "Verificação sem envio de mensagens. A entrega no Instagram ainda não foi comprovada por esta verificação.",
  };
}
