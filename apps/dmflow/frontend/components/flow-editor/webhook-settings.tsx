"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
export function WebhookSettings({ data, onChange }: { data: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const client = useQueryClient();
  const [name, setName] = useState(""); const [token, setToken] = useState("");
  const { data: credentials } = useQuery({ queryKey: ["webhook-credentials"], queryFn: () => api.get<{ id: string; name: string }[]>("/webhook-credentials") });
  const save = useMutation({ mutationFn: () => api.post<{ id: string }>("/webhook-credentials", { name, token }), onSuccess: (saved) => { setName(""); setToken(""); onChange({ credentialId: saved.id }); client.invalidateQueries({ queryKey: ["webhook-credentials"] }); } });
  const mappings = (data.responseMappings as { source: string; target: string }[]) ?? [];
  return <div className="flex flex-col gap-2 text-sm">
    <label>Autenticação Bearer<select className="w-full rounded border bg-background p-2" value={String(data.credentialId ?? "")} onChange={(e) => onChange({ credentialId: e.target.value || undefined })}><option value="">Sem autenticação</option>{credentials?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <details><summary>Salvar credencial protegida</summary><input aria-label="Nome da credencial" placeholder="Nome" className="w-full rounded border bg-background p-2" value={name} onChange={(e) => setName(e.target.value)} /><input aria-label="Token do webhook" type="password" autoComplete="new-password" placeholder="Token" className="w-full rounded border bg-background p-2" value={token} onChange={(e) => setToken(e.target.value)} /><button disabled={save.isPending || !name.trim() || !token} onClick={() => save.mutate()}>Salvar credencial</button>{save.isError && <p role="alert">Não foi possível salvar a credencial.</p>}</details>
    <label><input type="checkbox" checked={data.idempotent === true} onChange={(e) => onChange({ idempotent: e.target.checked })} /> Permitir até 3 tentativas para HTTP 429/5xx</label>
    <p className="text-xs text-muted-foreground">Ative tentativas somente se o destino garantir idempotência pela chave enviada. Timeout pode ter efeito remoto incerto. Use HTTPS público; destinos locais e redirecionamentos são bloqueados.</p>
    <span>Mapear campos da resposta</span>{mappings.map((mapping, i) => <div key={i} className="flex flex-col gap-1"><input aria-label={`Origem ${i + 1}`} placeholder="Resposta: data.id" className="rounded border bg-background p-1" value={mapping.source} onChange={(e) => onChange({ responseMappings: mappings.map((item, index) => index === i ? { ...item, source: e.target.value } : item) })} /><input aria-label={`Campo ${i + 1}`} placeholder="Salvar no campo" className="rounded border bg-background p-1" value={mapping.target} onChange={(e) => onChange({ responseMappings: mappings.map((item, index) => index === i ? { ...item, target: e.target.value } : item) })} /><button onClick={() => onChange({ responseMappings: mappings.filter((_, index) => index !== i) })}>Remover mapeamento</button></div>)}
    <button onClick={() => onChange({ responseMappings: [...mappings, { source: "", target: "" }] })}>Adicionar mapeamento</button>
  </div>;
}
