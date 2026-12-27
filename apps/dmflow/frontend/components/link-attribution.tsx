"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
export function LinkAttribution({ linkId }: { linkId: string }) {
  const [open, setOpen] = useState(false);
  const { data, error } = useQuery({ queryKey: ["link-attribution", linkId], queryFn: () => api.get<{ flowRunId: string | null; flowName: string | null; clicks: number; source: { keyword?: string; postId?: string } | null }[]>(`/tracked-links/${linkId}/attribution`), enabled: open });
  return <details className="mt-2 min-w-40 text-xs font-normal" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>Ver origem</summary>{error && <p>Não foi possível carregar.</p>}{data?.map((item) => <p className="mt-2" key={item.flowRunId ?? "unattributed"}>{item.flowName ?? "Sem atribuição"}: {item.clicks} cliques {item.source?.keyword ? `· ${item.source.keyword}` : ""}</p>)}<p className="mt-2 text-muted-foreground">Links antigos ou sem identificação assinada ficam sem atribuição. Cliques não comprovam venda.</p></details>;
}
