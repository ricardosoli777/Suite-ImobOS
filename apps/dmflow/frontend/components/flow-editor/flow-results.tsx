"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
export function FlowResults({ flowId }: { flowId: string }) {
  const [open, setOpen] = useState(false);
  const { data, error } = useQuery({ queryKey: ["flow-steps", flowId], queryFn: () => api.get<{ nodeId: string; status: string; _count: number }[]>(`/metrics/steps/${flowId}`), enabled: open, refetchInterval: open ? 10000 : false });
  return <div><Button size="sm" onClick={() => setOpen(!open)}>Etapas executadas</Button>{open && <section className="fixed inset-x-3 top-20 z-50 max-h-[70dvh] overflow-auto [overflow-wrap:anywhere] sm:absolute sm:inset-x-auto sm:left-4 sm:max-h-96 sm:w-80 rounded border border-border bg-card p-4 shadow-lg"><p className="font-medium">Passagens por etapa</p><p className="text-xs text-muted-foreground">Registros disponíveis após esta atualização. Execuções antigas não são reconstruídas.</p>{error && <p role="alert">Não foi possível carregar os resultados.</p>}{data?.map((step) => <p className="mt-2 text-sm" key={`${step.nodeId}-${step.status}`}>{step.nodeId}: {step.status} — {step._count}</p>)}{data?.length === 0 && <p className="mt-3 text-sm">Sem etapas registradas.</p>}</section>}</div>;
}
