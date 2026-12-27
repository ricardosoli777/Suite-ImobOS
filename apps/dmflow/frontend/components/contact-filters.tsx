"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
export function ContactFilters({ onChange }: { onChange: (query: string) => void }) {
  const [filters, setFilters] = useState({ tag: "", accountId: "", from: "", to: "" });
  const { data: accounts } = useQuery({ queryKey: ["instagram-accounts"], queryFn: () => api.get<{ id: string; igUsername: string }[]>("/instagram-accounts") });
  function update(key: keyof typeof filters, value: string) {
    const next = { ...filters, [key]: value }; setFilters(next);
    const params = new URLSearchParams();
    if (next.tag.trim()) params.set("tag", next.tag.trim());
    if (next.accountId) params.set("accountId", next.accountId);
    if (next.from) params.set("from", new Date(`${next.from}T00:00:00`).toISOString());
    if (next.to) params.set("to", new Date(`${next.to}T23:59:59.999`).toISOString());
    onChange(params.toString());
  }
  return <div className="grid min-w-0 grid-cols-2 items-end gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
    <label className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1">Tag<input className="min-w-0 w-full rounded border border-border bg-background p-2" aria-label="Filtrar por tag" placeholder="Tag" value={filters.tag} onChange={(e) => update("tag", e.target.value)} /></label>
    <label className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1">Instância<select className="min-w-0 w-full rounded border border-border bg-background p-2" aria-label="Filtrar por conta" value={filters.accountId} onChange={(e) => update("accountId", e.target.value)}><option value="">Todas as contas</option>{accounts?.map((account) => <option key={account.id} value={account.id}>@{account.igUsername}</option>)}</select></label>
    <label className="flex min-w-0 flex-col gap-1">De<input className="min-w-0 w-full rounded border border-border bg-background p-2" type="date" value={filters.from} onChange={(e) => update("from", e.target.value)} /></label>
    <label className="flex min-w-0 flex-col gap-1">Até<input className="min-w-0 w-full rounded border border-border bg-background p-2" type="date" value={filters.to} onChange={(e) => update("to", e.target.value)} /></label>
  </div>;
}
