"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
const statusLabels: Record<string, string> = { ok: "Aceitas", queued: "Na fila manual", processed: "Processadas na fila manual", uncertain: "Resultado incerto", automation_busy: "Conversa já em automação", human_paused: "Pausadas para atendimento humano", failed: "Falhas", skipped: "Bloqueadas pela janela", rate_limited: "Limitadas", follow_gate_pending: "Aguardando seguir", follow_gate_unknown: "Seguidor não confirmado" };
export function AutomationDiagnostics() {
  const queryClient = useQueryClient();
  const retry = useMutation({ mutationFn: (id: string) => api.post(`/events/${id}/retry`, {}), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["event-diagnostics"] }) });
  const { data: outcomes } = useQuery({ queryKey: ["automation-outcomes"], queryFn: () => api.get<{ states: { status: string; _count: number }[]; inactiveWaiting: number; qualified: number; human: number }>("/metrics/automation-outcomes"), refetchInterval: 30000 });
  const { data: messages, error } = useQuery({ queryKey: ["message-status"], queryFn: () => api.get<{ direction: string; status: string; _count: number }[]>("/metrics/message-status"), refetchInterval: 30000 });
  const { data: events } = useQuery({ queryKey: ["event-diagnostics"], queryFn: () => api.get<{ id: string; dispatchState: string; createdAt: string }[]>("/metrics/event-diagnostics"), refetchInterval: 30000 });
  return <Card className="p-4">
    <h2 className="text-lg font-semibold">Resultados e diagnóstico</h2>
    <p className="text-xs text-muted-foreground">Aceita significa confirmação da requisição pelo provedor. Entrega e leitura não são inferidas. Integrações aparecem separadas.</p>
    {error && <p role="alert">Não foi possível atualizar o diagnóstico.</p>}
    <div className="mt-3 flex flex-wrap gap-3">{messages?.filter((row) => row.direction !== "inbound").map((row) => <p className="rounded bg-muted p-2 text-sm" key={`${row.direction}-${row.status}`}>{row.direction === "integration" ? "Webhook" : row.direction === "queue" ? "Fila manual" : "Mensagem"}: {statusLabels[row.status] ?? row.status} — {row._count}</p>)}</div>
    {outcomes && <div className="mt-3 text-sm"><p>Qualificados pela tag “qualificado”: {outcomes.qualified} · Em atendimento humano: {outcomes.human}</p><p>Aguardando há mais de 24h: {outcomes.inactiveWaiting} (inatividade, sem comprovar abandono).</p><p>{outcomes.states.map((row) => `${row.status}: ${row._count}`).join(" · ")}</p></div>}
    {retry.isError && <p role="alert" className="mt-2 text-sm text-danger">{retry.error instanceof Error ? retry.error.message : "Não foi possível reprocessar."}</p>}
    {!!events?.length && <details className="mt-3"><summary>{events.length} eventos com diagnóstico pendente</summary>{events.map((event) => <p key={event.id} className="mt-2 text-xs">{event.id}: {event.dispatchState} — {new Date(event.createdAt).toLocaleString("pt-BR")} {event.dispatchState === "failed" && <button className="ml-2 underline" disabled={retry.isPending} onClick={() => retry.mutate(event.id)}>Reprocessar falha sem efeitos</button>}</p>)}<p className="mt-2 text-xs">Efeitos incertos precisam ser revisados antes de repetir, para evitar mensagens duplicadas.</p></details>}
  </Card>;
}
