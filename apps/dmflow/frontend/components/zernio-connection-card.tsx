"use client";

import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, Instagram, KeyRound, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export type ZernioSlot = "primary" | "secondary" | `account-${string}`;
export type ConnectionAccount = { id: string; igUsername?: string; username?: string; connected: boolean; connectionMethod: "zernio" | "legacy"; zernioKeySlot?: ZernioSlot; providerHealthy?: boolean; webhookHealthy?: boolean; checkedAt?: string; error?: string };
type AvailableAccount = { accountId: string; username: string };
type CheckResult = { connected: boolean; error?: string; checkedAt: string };

export function ZernioConnectionCard({ slot, configured, account, canManage, migrationId, refresh, onRemoved }: {
  slot: ZernioSlot; configured: boolean; account?: ConnectionAccount; canManage: boolean; migrationId?: string; refresh: () => Promise<void>; onRemoved?: () => void;
}) {
  const [keyOpen, setKeyOpen] = useState(!configured);
  const [keyValue, setKeyValue] = useState("");
  const [choices, setChoices] = useState<AvailableAccount[] | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);
  const fail = (error: unknown) => setFeedback({ error: true, message: error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente." });
  const saved = async () => { setCheckResult(null); await refresh(); };
  const key = useMutation({
    mutationFn: () => api.put("/zernio-api-key", { apiKey: keyValue.trim(), slot }),
    onSuccess: async () => { setKeyValue(""); setKeyOpen(false); setFeedback({ error: false, message: "Acesso validado. Agora escolha sua conta Instagram." }); await saved(); }, onError: fail,
  });
  const list = useMutation({
    mutationFn: () => api.get<{ accounts: AvailableAccount[] }>(`/zernio-accounts?slot=${slot}`),
    onSuccess: (result) => { setChoices(result.accounts); setFeedback(null); }, onError: fail,
  });
  const select = useMutation({
    mutationFn: (accountId: string) => api.post("/zernio-accounts/select", { accountId, slot, ...(migrationId ? { instagramAccountId: migrationId } : {}) }),
    onSuccess: async () => { setChoices(null); setFeedback({ error: false, message: "Conta conectada. Sua configuração está pronta para ser verificada." }); await saved(); }, onError: async (error) => { fail(error); await refresh(); },
  });
  const test = useMutation({
    mutationFn: () => api.post<CheckResult>("/zernio-connection/test", { slot }),
    onSuccess: async (result) => { setCheckResult(result); setFeedback({ error: !result.connected, message: result.connected ? "Conta e configuração de automação verificadas." : result.error ?? "Verifique a conexão." }); await refresh(); }, onError: fail,
  });
  const reconnect = useMutation({
    mutationFn: () => api.post("/zernio-connection/reconnect", { slot }),
    onSuccess: async () => { setFeedback({ error: false, message: "Conexão restabelecida. Você já pode verificar o status." }); await saved(); }, onError: async (error) => { fail(error); await refresh(); },
  });
  const connect = useMutation({
    mutationFn: () => api.get<{ authUrl: string }>(`/oauth/zernio/start?slot=${slot}`),
    onSuccess: ({ authUrl }) => { window.location.assign(authUrl); }, onError: fail,
  });
  const remove = useMutation({
    mutationFn: async () => { if (account) await api.delete(`/instagram-accounts/${account.id}`); },
    onSuccess: async () => { onRemoved?.(); await saved(); }, onError: fail,
  });
  const deleteInstance = () => {
    if (!window.confirm(`Excluir a instância ${username ? `@${username}` : "do Instagram"}? As automações deixarão de receber eventos por ela.`)) return;
    setFeedback(null);
    remove.mutate();
  };
  const busy = key.isPending || list.isPending || select.isPending || test.isPending || reconnect.isPending || connect.isPending || remove.isPending;
  const connected = checkResult?.connected ?? account?.connected ?? false;
  const username = account?.username || account?.igUsername;
  const checkedAt = checkResult?.checkedAt ?? account?.checkedAt;

  return (
    <Card className="overflow-hidden" aria-label={username ? `Instância @${username}` : "Nova instância Zernio"}>
      <CardHeader className="gap-4 p-4 pb-4 sm:p-6 sm:pb-5"><div className="flex flex-wrap items-center gap-3"><div className="flex min-w-0 w-full items-center gap-3 sm:w-auto sm:flex-1"><div className="rounded-xl bg-primary/10 p-3 text-primary"><Instagram size={22} /></div><div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Instagram · Zernio</p><h2 className="mt-1 truncate text-lg font-semibold">{username ? `@${username}` : "Nova instância"}</h2></div></div><Badge variant={connected ? "ativo" : configured ? "pausado" : "rascunho"}>{connected ? "Conectada" : configured ? "Atenção" : "Configurar"}</Badge>{canManage && (account || onRemoved) && <Button type="button" variant="ghost" className="ml-auto h-10 w-10 shrink-0 p-0 text-danger" title="Excluir instância" aria-label={username ? `Excluir instância @${username}` : "Excluir instância"} disabled={busy} onClick={deleteInstance}><Trash2 size={18} aria-hidden="true" /></Button>}</div></CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-5 p-4 pt-0 sm:p-6 sm:pt-0">
        <div className="grid gap-3 rounded-[var(--radius)] bg-muted/40 p-3 text-sm sm:p-4">
          <div className="flex justify-between gap-3"><span className="text-muted-foreground">Acesso ao Zernio</span><span>{configured ? "Configurado" : "Pendente"}</span></div>
          <div className="flex justify-between gap-3"><span className="text-muted-foreground">Conta Instagram</span><span className="truncate">{username ? `@${username}` : "Escolher conta"}</span></div>
          <div className="flex justify-between gap-3"><span className="text-muted-foreground">Automação</span><span className={connected ? "text-success" : "text-muted-foreground"}>{connected ? "Configurada" : "Aguardando conexão"}</span></div>
        </div>
        {!connected && account?.error && !feedback && <p role="status" className="text-sm text-warning">{account.error}</p>}
        {checkedAt && <p className="text-xs text-muted-foreground">Última verificação: <time dateTime={checkedAt} suppressHydrationWarning>{new Date(checkedAt).toLocaleString("pt-BR")}</time></p>}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={`text-sm ${feedback.error ? "text-danger" : "text-success"}`}>{feedback.message}</p>}
        {canManage && <>
          {configured && <div className="flex flex-wrap gap-2"><Button variant={account ? "secondary" : "primary"} onClick={() => list.mutate()} disabled={busy}><Instagram size={15} />{list.isPending ? "Buscando contas..." : account ? "Trocar conta" : "Escolher conta"}</Button>{account && <><Button onClick={() => test.mutate()} disabled={busy}><ShieldCheck size={15} />{test.isPending ? "Verificando..." : "Testar instância"}</Button>{!connected && <Button variant="secondary" onClick={() => reconnect.mutate()} disabled={busy}><RefreshCw size={15} />{reconnect.isPending ? "Reconectando..." : "Reconectar"}</Button>}</>}</div>}
          {choices && <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-border p-4"><p className="text-sm font-medium">Escolha a conta deste acesso</p>{choices.map((choice) => <Button key={choice.accountId} variant="secondary" onClick={() => select.mutate(choice.accountId)} disabled={busy}>@{choice.username || "Conta Instagram"}</Button>)}{choices.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma conta Instagram encontrada neste acesso.</p>}<Button variant="ghost" onClick={() => connect.mutate()} disabled={busy}>{connect.isPending ? "Abrindo Zernio..." : "Conectar outra conta no Zernio"}</Button><Button variant="ghost" onClick={() => setChoices(null)}>Fechar seleção</Button></div>}
          <div className="border-t border-border pt-4"><button type="button" className="flex w-full items-center justify-between gap-2 text-sm text-muted-foreground hover:text-foreground" aria-expanded={keyOpen} onClick={() => setKeyOpen(!keyOpen)}><span className="flex items-center gap-2"><KeyRound size={15} />{configured ? "Gerenciar acesso ao Zernio" : "Configurar acesso ao Zernio"}</span><ChevronDown size={15} /></button>{keyOpen && <form className="mt-4 flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); setFeedback(null); key.mutate(); }}><label className="flex flex-col gap-2 text-sm">Chave de acesso ao Zernio<input type="password" autoComplete="new-password" value={keyValue} onChange={(event) => setKeyValue(event.target.value)} placeholder={configured ? "Cole uma nova chave para substituir" : "Cole sua chave de API do Zernio"} className="w-full rounded-[var(--radius)] border border-border bg-background p-2.5 outline-none focus:ring-2 focus:ring-primary" required /></label><p className="text-xs text-muted-foreground">A chave salva fica protegida e não é exibida novamente.</p><Button type="submit" disabled={busy || !keyValue.trim()} className="w-fit"><CheckCircle2 size={15} />{key.isPending ? "Validando..." : "Salvar acesso"}</Button></form>}</div>
        </>}
      </CardContent>
    </Card>
  );
}
