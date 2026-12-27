"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, getCurrentWorkspaceId, getWorkspaces } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Key = { id: string; name: string; createdAt: string; revokedAt: string | null };

export function IntegrationKeys({ base }: { base: string }) {
  const [allowed, setAllowed] = useState(false);
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState("");
  const [issued, setIssued] = useState<{ id: string; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  async function load() { setKeys(await api.get<Key[]>("/integration-keys")); }
  useEffect(() => {
    const role = getWorkspaces().find(w => w.id === getCurrentWorkspaceId())?.role;
    if (role !== "OWNER" && role !== "ADMIN") return;
    setAllowed(true);
    void load().catch(e => setError(e instanceof Error ? e.message : "Não foi possível listar as chaves."));
  }, []);
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const key = await api.post<{ id: string; token: string }>("/integration-keys", { name: name.trim() });
      setIssued(key); setName(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível gerar a chave."); }
    finally { setBusy(false); }
  }
  async function revoke(id: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api.delete(`/integration-keys/${encodeURIComponent(id)}`);
      if (issued?.id === id) setIssued(null);
      setConfirmId(null); setNotice("Chave revogada. Novas chamadas com ela serão recusadas."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível revogar a chave."); }
    finally { setBusy(false); }
  }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Copiado."); }
    catch { setError("Não foi possível copiar. Selecione o texto no campo."); }
  }
  return <div className="space-y-3 rounded-lg border border-border p-4">
    <h3 className="font-semibold">Chaves para ferramentas externas</h3>
    <p className="text-sm">Gere uma chave para conectar outra ferramenta ao DMFlow. Informe a chave e o endereço da API na configuração de conexão dessa ferramenta.</p>
    {!allowed ? <p className="text-sm text-muted-foreground">Somente proprietários e administradores podem gerenciar chaves deste workspace.</p> : <>
      <form onSubmit={event => void create(event)} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm">Nome da integração<input className="mt-1 block w-full rounded border border-border bg-background p-2" value={name} onChange={e => setName(e.target.value)} maxLength={100} placeholder="Ex.: publicador Fundo HQ" required /></label>
        <Button type="submit" disabled={busy || !name.trim() || !!issued}>Gerar chave</Button>
      </form>
      {issued && <div className="space-y-2" role="status"><p className="text-sm">Chave gerada. Copie e guarde agora: o valor completo só aparece nesta emissão. Ao sair ou dispensar, ele não poderá ser recuperado.</p><Button variant="secondary" onClick={() => { setIssued(null); setNotice(""); }}>Já guardei, ocultar chave</Button></div>}
      <div className="space-y-2">{keys.map(key => <div key={key.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2 text-sm"><span className="min-w-0 [overflow-wrap:anywhere]">{key.name} — {key.revokedAt ? "Revogada" : "Ativa"}</span>{!key.revokedAt && (confirmId === key.id ? <div className="flex flex-wrap gap-2"><span>Interromper o acesso desta integração?</span><Button variant="destructive" size="sm" disabled={busy} onClick={() => void revoke(key.id)}>Confirmar revogação</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmId(null)}>Cancelar</Button></div> : <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirmId(key.id)}>Revogar</Button>)}</div>)}</div>
    </>}
    <label className="block text-sm">Endereço da API externa<input readOnly value={`${base}/external/v1`} className="mt-1 block w-full rounded border border-border bg-background p-2" /></label>
    {issued && <label className="block text-sm">Chave de integração<input readOnly value={issued.token} className="mt-1 block w-full rounded border border-border bg-background p-2 font-mono" /></label>}
    <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void copy(`${base}/external/v1`)}>Copiar endereço da API</Button>{issued && <Button variant="secondary" onClick={() => void copy(issued.token)}>Copiar chave</Button>}</div>
    <p className="text-sm text-muted-foreground">As chaves são vinculadas a este workspace e armazenadas como hash no banco de dados do DMFlow. Gerencie o acesso das ferramentas por esta tela.</p>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </div>;
}
