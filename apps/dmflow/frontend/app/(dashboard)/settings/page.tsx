"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Instagram, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ThemePicker } from "@/components/theme-picker";
import { ZernioConnectionCard, type ConnectionAccount, type ZernioSlot } from "@/components/zernio-connection-card";

type KeyStatus = { configured: boolean; secondaryConfigured: boolean; canManage: boolean };


export default function SettingsPage() {
  const client = useQueryClient();
  const [draft, setDraft] = useState<ZernioSlot | null>(null);
  const [migration, setMigration] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | null>(null);
  const accounts = useQuery({ queryKey: ["instagram-accounts"], queryFn: () => api.get<ConnectionAccount[]>("/instagram-accounts") });
  const keys = useQuery({ queryKey: ["zernio-api-key"], queryFn: () => api.get<KeyStatus>("/zernio-api-key") });
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("zernio");
    if (result) setNotice(result === "success" ? "Instância conectada. Confira o status no card abaixo." : "A conexão não foi concluída. Tente novamente no card.");
  }, []);
  const slots: ZernioSlot[] = Array.from(new Set<ZernioSlot>(["primary", "secondary", ...(accounts.data ?? []).flatMap((account) => account.zernioKeySlot ? [account.zernioKeySlot] : []), ...(draft ? [draft] : [])]));
  const configured = (slot: ZernioSlot) => Boolean(slot !== "secondary" ? keys.data?.configured : keys.data?.secondaryConfigured);
  const accountFor = (slot: ZernioSlot) => accounts.data?.find((account) => account.connectionMethod === "zernio" && account.zernioKeySlot === slot);
  const free: ZernioSlot = slots.find((slot) => !accountFor(slot) && slot !== draft) ?? `account-${crypto.randomUUID()}`;
  const migrationSlot = free;
  const visible = slots.filter((slot) => accountFor(slot) || draft === slot);
  const refresh = async () => {
    await Promise.all([client.invalidateQueries({ queryKey: ["instagram-accounts"] }), client.invalidateQueries({ queryKey: ["zernio-api-key"] }), client.invalidateQueries({ queryKey: ["metrics-health"] })]);
  };
  const loading = accounts.isLoading || keys.isLoading;
  const error = accounts.error ?? keys.error;
  const legacy = accounts.data?.filter((account) => account.connectionMethod !== "zernio") ?? [];

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="rounded border border-border bg-card p-4"><ThemePicker /></div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div><h1 className="text-2xl font-bold">Instâncias do Instagram</h1><p className="mt-2 text-sm text-muted-foreground">Conecte pelo Zernio e gerencie suas instâncias em um só lugar.</p></div>
        {keys.data?.canManage && free && draft !== free && <Button onClick={() => { setMigration(undefined); setDraft(free); }}><Plus size={16} />Adicionar instância</Button>}
      </div>
      {notice && <p role="status" className="rounded-[var(--radius)] border border-border bg-card p-4 text-sm">{notice}</p>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger"><span>{error instanceof Error ? error.message : "Não foi possível carregar as instâncias."}</span><Button variant="secondary" onClick={() => { void refresh(); }}>Tentar novamente</Button></div>}
      {loading && <p role="status" className="text-sm text-muted-foreground">Verificando suas instâncias...</p>}
      {!loading && !error && visible.length === 0 && <Card><CardContent className="flex flex-col items-start gap-4 p-8"><Instagram size={28} className="text-primary" /><h2 className="text-lg font-semibold">Sua primeira instância</h2><p className="text-sm text-muted-foreground">Adicione o acesso ao Zernio e escolha a conta Instagram que vai receber suas automações.</p>{keys.data?.canManage ? <Button onClick={() => setDraft("primary")}><Plus size={16} />Adicionar instância</Button> : <p className="text-sm text-muted-foreground">Peça a um administrador para conectar uma conta.</p>}</CardContent></Card>}
      {!loading && <div className="grid items-start gap-5 lg:grid-cols-2">{visible.map((slot) => <ZernioConnectionCard key={slot} slot={slot} configured={configured(slot)} account={accountFor(slot)} canManage={Boolean(keys.data?.canManage)} migrationId={draft === slot ? migration : undefined} refresh={refresh} onRemoved={() => { setDraft(null); setMigration(undefined); setNotice("Instância excluída."); }} />)}</div>}
      {!loading && legacy.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-lg font-semibold">Contas para conectar ao Zernio</h2><p className="text-sm text-muted-foreground">O histórico dessas contas continua preservado. Escolha a mesma conta no Zernio para manter os vínculos.</p>{legacy.map((account) => <Card key={account.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><span>{account.username || account.igUsername ? `@${account.username || account.igUsername}` : "Conta sem conexão"}</span>{keys.data?.canManage && migrationSlot && <Button variant="secondary" onClick={() => { setMigration(account.id); setDraft(migrationSlot); }}>Conectar pelo Zernio</Button>}</CardContent></Card>)}</section>}
    </div>
  );
}
