"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, FlaskConical, Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BUILTIN_VARIABLES, VariablePicker } from "@/components/ui/variable-picker";
import { AutomationCheckResult, type AutomationCheck } from "@/components/automation-check-result";

type TriggerType = "comment" | "dm_keyword" | "dm_default" | "live_comment" | "ad_comment" | "story_mention" | "story_reply" | "referral";
// Gatilhos que respondem a comentário (post/reel, Live ou conteúdo impulsionado).
const isCommentLike = (type: TriggerType) => type === "comment" || type === "live_comment" || type === "ad_comment";
const TRIGGER_LABELS: Record<TriggerType, string> = { comment: "Comentário", dm_keyword: "DM", dm_default: "DM livre", live_comment: "Comentário em Live", ad_comment: "Comentário em anúncio", story_mention: "Menção em Story", story_reply: "Resposta a Story", referral: "Anúncio / link para Direct" };

const TRIGGER_NAMES: Record<TriggerType, string> = { ...TRIGGER_LABELS, comment: "Comentário em post/reel", dm_keyword: "DM com palavra-chave", dm_default: "DM livre · resposta padrão" };
const TRIGGER_HELP: Record<TriggerType, string> = {
  comment: "Envia uma primeira mensagem privada a quem comentar no post/reel escolhido. Use uma palavra ou deixe em branco para qualquer comentário. Serve também sem anúncio; a pessoa precisa responder à DM para continuar o fluxo.",
  dm_keyword: "Inicia o fluxo quando alguém envia uma DM contendo a palavra ou frase configurada. Ex.: enviar QUERO no Direct para receber um material. Funciona sem anúncio.",
  dm_default: "Responde às DMs que não correspondem a outra palavra-chave e não têm conversa automática em andamento. Serve para acolher perguntas espontâneas; configure uma resposta padrão por conta.",
  live_comment: "Envia uma primeira mensagem privada a quem comentar durante uma Live da conta, com palavra opcional. Exige transmissão ao vivo; a resposta privada precisa sair enquanto ela estiver no ar.",
  ad_comment: "Envia uma primeira mensagem privada a quem comentar em conteúdo identificado como anúncio ou impulsionado. Palavra opcional. Depende do comentário e da identificação do anúncio recebida pela integração.",
  story_mention: "Responde por DM a quem publicar um Story público marcando seu @perfil. Serve para agradecer ou oferecer um próximo passo. Não usa palavra-chave nem exige anúncio.",
  story_reply: "Inicia o fluxo quando alguém responde por DM a um Story seu. Palavra opcional: em branco aceita qualquer resposta identificada como Story. Publique o Story e peça uma resposta; não exige anúncio.",
  referral: "Usa o ref ou ID exato recebido de um anúncio/link que abre o Direct. A pessoa clica e envia uma mensagem; clique sozinho apenas guarda a origem por até 24h. Links não exigem campanha paga, mas a integração precisa enviar a referência."
};

type Trigger = {
  id: string;
  type: TriggerType;
  postId: string | null;
  instagramAccountId: string | null;
  keyword: string | null;
  publicReplyText: string | null;
  active: boolean;
  hitCount: number;
  flow: { name: string };
};

type TriggerDetail = Trigger & {
  flowRuns: {
    id: string;
    status: string;
    createdAt: string;
    contact: { name: string | null; username: string | null; igsid: string };
  }[];
};

type Flow = { id: string; name: string; state?: string; generation?: { suggestedTrigger?: { type: TriggerType; keyword?: string } } };

type IgMedia = {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
};

type InstagramAccountOption = { id: string; igUsername: string; connected: boolean };

export default function TriggersPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<TriggerType>("comment");
  const [postId, setPostId] = useState("");
  const [keyword, setKeyword] = useState("");
  const [publicReplyText, setPublicReplyText] = useState("");
  const publicReplyRef = useRef<HTMLInputElement>(null);
  const [flowId, setFlowId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");

  const { data: triggers } = useQuery({
    queryKey: ["triggers"],
    queryFn: () => api.get<Trigger[]>("/triggers"),
  });

  const [editingKeywordId, setEditingKeywordId] = useState<string | null>(null);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; message?: string; result?: AutomationCheck } | null>(null);

  const updateTrigger = useMutation({
    mutationFn: ({
      id,
      ...patch
    }: {
      id: string;
      active?: boolean;
      keyword?: string | null;
      publicReplyText?: string | null;
      flowId?: string;
    }) =>
      api.patch(`/triggers/${id}`, patch),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível atualizar."),
  });

  const deleteTrigger = useMutation({
    mutationFn: (id: string) => api.delete(`/triggers/${id}`),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível excluir."),
  });

  const testTrigger = useMutation({
    mutationFn: (id: string) => api.post<AutomationCheck>(`/triggers/${id}/check`, {}),
    onSuccess: (res, id) => {
      setTestResult({
        id,
        result: res,
      });
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
    onError: (err: unknown, id) =>
      setTestResult({ id, message: err instanceof Error ? err.message : "Falha ao verificar automação." }),
  });

  function startEditingKeyword(t: Trigger) {
    setActionError(null);
    setEditingKeywordId(t.id);
    setKeywordDraft(t.keyword ?? "");
  }

  function saveKeyword(id: string) {
    if (updateTrigger.isPending) return;
    const trigger = triggers?.find((item) => item.id === id);
    if (trigger?.type === "dm_keyword" && !keywordDraft.trim()) {
      setActionError("Informe a palavra-chave da DM antes de salvar.");
      return;
    }
    updateTrigger.mutate({ id, keyword: keywordDraft.trim() || null }, {
      onSuccess: () => {
        setEditingKeywordId(null);
        queryClient.invalidateQueries({ queryKey: ["trigger-detail", id] });
      },
    });
  }

  function handleDeleteTrigger(t: Trigger) {
    const label = t.type === "comment" ? `post ${t.postId}` : t.type === "dm_default" ? "DM livre" : t.type === "live_comment" ? "comentário em Live" : t.type === "ad_comment" ? "comentário em anúncio" : t.type === "story_mention" ? "menção em Story" : `DM "${t.keyword}"`;
    if (!window.confirm(`Excluir esta automação (${label})? Essa ação não pode ser desfeita.`)) return;
    deleteTrigger.mutate(t.id);
  }

  const { data: flows } = useQuery({
    queryKey: ["flows"],
    queryFn: () => api.get<Flow[]>("/flows"),
  });
  const prefilled = useRef(false);
  useEffect(() => {
    if (!flows || prefilled.current) return;
    prefilled.current = true;
    const requestedId = new URLSearchParams(window.location.search).get("flowId");
    if (!requestedId) return;
    const selected = flows.find(flow => flow.id === requestedId);
    setShowForm(true);
    if (!selected || selected.state === "draft") { setError("Abra o fluxo e use Salvar e aprovar antes de conectar ao gatilho."); return; }
    setFlowId(selected.id);
    const suggestion = selected.generation?.suggestedTrigger;
    if (suggestion) { setType(suggestion.type); setKeyword(suggestion.keyword ?? ""); }
  }, [flows]);

  // RF17 — workspace pode ter mais de uma conta Instagram conectada; escolhe
  // qual delas navegar pra pegar o postId do trigger.
  const { data: accounts } = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: () => api.get<InstagramAccountOption[]>("/instagram-accounts"),
  });

  useEffect(() => {
    if (!accountId && accounts?.length) setAccountId((accounts.find((account) => account.connected) ?? accounts[0]).id);
  }, [accounts, accountId]);

  // RF: busca os posts/reels reais da conta escolhida — atualiza sempre que
  // a aba de criação abre ou a conta muda, pra sempre puxar o conteúdo mais recente.
  const {
    data: mediaData,
    isLoading: loadingMedia,
    error: mediaError,
    refetch: refetchMedia,
    isFetching: refreshingMedia,
  } = useQuery({
    queryKey: ["instagram-media", accountId],
    queryFn: () => api.get<{ media: IgMedia[] }>(`/instagram/media?accountId=${accountId}`),
    enabled: showForm && type === "comment" && Boolean(accountId),
  });

  const create = useMutation({
    mutationFn: () =>
      api.post("/triggers", {
        type,
        postId: type === "comment" ? postId : undefined,
        keyword: type === "dm_default" || type === "story_mention" ? undefined : keyword.trim() || undefined,
        publicReplyText: isCommentLike(type) ? publicReplyText.trim() || undefined : undefined,
        flowId,
        instagramAccountId: accountId,
      }),
    onSuccess: () => {
      setShowForm(false);
      setPostId("");
      setKeyword("");
      setPublicReplyText("");
      setFlowId("");
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : "Erro ao criar"),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!flowId) {
      setError("Escolha um fluxo.");
      return;
    }
    if (!accountId) {
      setError("Conecte uma conta Instagram antes de criar a automação.");
      return;
    }
    if (type === "comment" && !postId.trim()) {
      setError("Escolha um post/reel.");
      return;
    }
    if (type === "dm_keyword" && !keyword.trim()) {
      setError("Informe a palavra-chave que a pessoa vai mandar por DM.");
      return;
    }
    create.mutate();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Triggers</h1>
        <Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Cancelar" : "Nova automação"}</Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Use Verificar para conferir a configuração, a conexão e o processador de cada automação. A verificação não envia mensagens.
      </p>

      {showForm && (
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
            <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-2" role="group" aria-label="Tipo de gatilho">
              {(Object.keys(TRIGGER_HELP) as TriggerType[]).map((entry) => (
                <button key={entry} type="button" onClick={() => setType(entry)} aria-pressed={type === entry}
                  data-help={TRIGGER_HELP[entry]} className={`shrink-0 whitespace-nowrap rounded-[var(--radius)] border px-3 py-1.5 text-sm ${type === entry ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
                  {TRIGGER_NAMES[entry]}<span aria-hidden="true" className="ml-1 text-muted-foreground after:content-['ⓘ']" />
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{TRIGGER_HELP[type]}</p>
            {type === "story_reply" && <p>Palavra opcional: em branco aceita qualquer resposta ao Story.</p>}
            {type === "referral" && <p>Informe o código ref ou ID do anúncio exato. O envio aguarda uma mensagem da pessoa.</p>}
            {type === "story_mention" && <p className="rounded border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Responde por DM a quem marcar o seu perfil em um Story público. A pessoa não escreve texto, então não há palavra-chave. Quem já está numa conversa com automação não é interrompido.</p>}
            {type === "live_comment" && <p className="rounded border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Responde a comentários feitos durante uma transmissão ao vivo da conta. Não é preciso escolher um post: vale para qualquer Live. O Instagram só aceita a resposta privada enquanto a transmissão está no ar. Um gatilho de post/reel específico continua tendo prioridade.</p>}
            {type === "ad_comment" && <p className="rounded border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Responde a comentários em posts ou anúncios impulsionados. Não é o anúncio que abre o Direct. Um gatilho de post/reel específico para o mesmo post continua tendo prioridade.</p>}
            {type === "dm_default" && <p className="rounded border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Responde a mensagens recebidas que não correspondem a uma palavra-chave. Uma conversa já em andamento continua no próprio fluxo. Use apenas uma resposta padrão por conta para manter a entrada previsível.</p>}

            {(accounts?.length ?? 0) > 1 && (
              <label className="flex flex-col gap-1 text-sm">
                Conta Instagram desta automação
                <select
                  className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                  value={accountId}
                  onChange={(e) => { setAccountId(e.target.value); setPostId(""); }}
                >
                  {accounts!.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.igUsername ? `@${a.igUsername}` : "Conta sem username salvo"}{!a.connected ? " (desconectada)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {type === "comment" && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium">Escolha o post/reel</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => refetchMedia()}
                    disabled={refreshingMedia}
                  >
                    <RefreshCw size={14} className={refreshingMedia ? "animate-spin" : ""} />
                    Atualizar
                  </Button>
                </div>

                {!accounts?.length && (
                  <p className="text-sm text-danger">
                    Nenhuma conta Instagram conectada — configure em Configurações antes de criar um trigger de
                    comentário.
                  </p>
                )}

                {loadingMedia && <p className="text-sm text-muted-foreground">Buscando posts e reels...</p>}

                {mediaError && (
                  <p className="text-sm text-danger">
                    {mediaError instanceof Error ? mediaError.message : "Erro ao buscar posts"} — verifique a
                    conexão em Configurações.
                  </p>
                )}

                {!loadingMedia && !mediaError && (mediaData?.media?.length ?? 0) === 0 && (
                  <p className="text-sm text-muted-foreground">Nenhum post/reel encontrado na conta conectada.</p>
                )}

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {(mediaData?.media ?? []).map((m) => {
                    const thumb = m.thumbnail_url || m.media_url;
                    const selected = postId === m.id;
                    return (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setPostId(m.id)}
                        title={m.caption}
                        className={`group relative aspect-square overflow-hidden rounded-[var(--radius)] border-2 ${
                          selected ? "border-primary" : "border-transparent"
                        }`}
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt={m.caption ?? ""} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground">
                            sem preview
                          </div>
                        )}
                        {m.media_type === "VIDEO" && (
                          <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] text-white">
                            Reel
                          </span>
                        )}
                        {selected && (
                          <div className="absolute inset-0 flex items-center justify-center bg-primary/30">
                            <Badge variant="ativo">Selecionado</Badge>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {type !== "dm_default" && type !== "story_mention" && <label className="flex flex-col gap-1 text-sm">
              {type === "referral" ? "Código ref ou ID do anúncio (correspondência exata)" : type === "story_reply" ? "Palavra-chave opcional para resposta ao Story" : isCommentLike(type)
                ? "Palavra-chave (deixe em branco pra disparar em qualquer comentário; se preencher, dispara quando o comentário CONTIVER essa palavra)"
                : "Palavra-chave (obrigatória — dispara quando a DM CONTIVER essa palavra, não precisa ser a mensagem inteira)"}
              <input
                className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                placeholder="Uma palavra ou frase, ex.: quero"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </label>}
            {type !== "dm_default" && type !== "story_mention" && <p className="text-xs text-muted-foreground">Uma palavra ou frase por gatilho. Para QUERO ou PREÇO, crie dois gatilhos ligados ao mesmo fluxo. Vírgulas não separam palavras automaticamente.</p>}

            {isCommentLike(type) && (
              <label className="flex flex-col gap-1 text-sm">
                Resposta pública no comentário (opcional — some antes da DM, tipo prova social)
                <input
                  ref={publicReplyRef}
                  className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                  placeholder="ex: {{name}}, te chamei no DM! 📩"
                  value={publicReplyText}
                  onChange={(e) => setPublicReplyText(e.target.value)}
                />
                <VariablePicker
                  variables={BUILTIN_VARIABLES}
                  fieldRef={publicReplyRef}
                  value={publicReplyText}
                  onChange={setPublicReplyText}
                />
              </label>
            )}

            <label className="flex flex-col gap-1 text-sm">
              Fluxo a disparar
              <select
                className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                value={flowId}
                onChange={(e) => setFlowId(e.target.value)}
              >
                <option value="">Escolha um fluxo...</option>
                {(flows ?? []).map((f) => (
                  <option key={f.id} value={f.id} disabled={f.state === "draft"}>
                    {f.name}{f.state === "draft" ? " (aguarda aprovação)" : ""}
                  </option>
                ))}
              </select>
              {!flows?.length && (
                <span className="text-xs text-muted-foreground">
                  Nenhum fluxo criado ainda — crie um em &ldquo;Fluxos&rdquo; primeiro.
                </span>
              )}
            </label>

            {error && <p className="text-sm text-danger">{error}</p>}

            <Button type="submit" disabled={create.isPending} className="w-fit">
              {create.isPending ? "Criando..." : "Criar automação"}
            </Button>
          </form>
        </Card>
      )}

      {actionError && <p className="text-sm text-danger">{actionError}</p>}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[42rem] text-sm">
          <thead className="border-b border-border bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="p-4 font-medium" />
              <th className="p-4 font-medium">Tipo</th>
              <th className="p-4 font-medium">Post / Palavra-chave</th>
              <th className="p-4 font-medium">Fluxo</th>
              <th className="p-4 font-medium">Disparos</th>
              <th className="p-4 font-medium">Status</th>
              <th className="p-4 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {(triggers ?? []).map((t) => (
              <TriggerRow
                key={t.id}
                trigger={t}
                accountLabel={t.instagramAccountId ? (accounts?.find((account) => account.id === t.instagramAccountId)?.igUsername || "Conta específica") : "Todas (legado)"}
                flows={flows ?? []}
                expanded={expandedId === t.id}
                onToggleExpand={() => setExpandedId(expandedId === t.id ? null : t.id)}
                editingKeyword={editingKeywordId === t.id}
                keywordDraft={keywordDraft}
                onStartEditKeyword={() => startEditingKeyword(t)}
                onKeywordDraftChange={setKeywordDraft}
                onSaveKeyword={() => saveKeyword(t.id)}
                onCancelEditKeyword={() => setEditingKeywordId(null)}
                onToggleActive={() => updateTrigger.mutate({ id: t.id, active: !t.active })}
                onChangeFlow={(newFlowId) => updateTrigger.mutate({ id: t.id, flowId: newFlowId })}
                onChangePublicReply={(text) => updateTrigger.mutate({ id: t.id, publicReplyText: text || null })}
                onDelete={() => handleDeleteTrigger(t)}
                onTest={() => {
                  setTestResult(null);
                  testTrigger.mutate(t.id);
                }}
                testing={testTrigger.isPending && testTrigger.variables === t.id}
                testResult={testResult?.id === t.id ? testResult : null}
                updatePending={updateTrigger.isPending}
                deletePending={deleteTrigger.isPending}
              />
            ))}
            {!triggers?.length && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  Nenhum trigger criado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function TriggerRow(props: {
  trigger: Trigger;
  accountLabel: string;
  flows: Flow[];
  expanded: boolean;
  onToggleExpand: () => void;
  editingKeyword: boolean;
  keywordDraft: string;
  onStartEditKeyword: () => void;
  onKeywordDraftChange: (v: string) => void;
  onSaveKeyword: () => void;
  onCancelEditKeyword: () => void;
  onToggleActive: () => void;
  onChangeFlow: (flowId: string) => void;
  onChangePublicReply: (text: string) => void;
  onDelete: () => void;
  onTest: () => void;
  testing: boolean;
  testResult: { message?: string; result?: AutomationCheck } | null;
  updatePending: boolean;
  deletePending: boolean;
}) {
  const { trigger: t, expanded } = props;

  const { data: detail } = useQuery({
    queryKey: ["trigger-detail", t.id],
    queryFn: () => api.get<TriggerDetail>(`/triggers/${t.id}`),
    enabled: expanded,
  });

  const [publicReplyDraft, setPublicReplyDraft] = useState(t.publicReplyText ?? "");
  const publicReplyEditRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <tr className="border-b border-border last:border-0">
        <td className="p-4">
          <button
            type="button"
            onClick={props.onToggleExpand}
            className="rounded p-1 text-muted-foreground hover:bg-muted"
            title="Abrir detalhes"
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </td>
        <td className="p-4">
          <div className="flex flex-col items-start gap-1">
            <Badge variant={t.active ? "ativo" : "pausado"}>
              {TRIGGER_LABELS[t.type] ?? "DM"}
            </Badge>
            <span className="text-xs text-muted-foreground">{props.accountLabel}</span>
          </div>
        </td>
        <td className="p-4">
          <div className="flex flex-col items-start gap-2">
            {t.type === "comment" && (
              <span className="max-w-[200px] truncate font-mono text-xs text-muted-foreground" title={t.postId ?? ""}>
                Post: {t.postId}
              </span>
            )}
            {props.editingKeyword ? (
              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1 text-xs">
                  Palavra-chave
                  <input
                    autoFocus
                    disabled={props.updatePending}
                    className="w-48 rounded-[var(--radius)] border border-border bg-background p-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                    value={props.keywordDraft}
                    onChange={(e) => props.onKeywordDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); props.onSaveKeyword(); }
                      if (e.key === "Escape" && !props.updatePending) props.onCancelEditKeyword();
                    }}
                  />
                </label>
                {isCommentLike(t.type) && <span className="text-xs text-muted-foreground">Em branco: qualquer comentário.</span>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={props.onSaveKeyword} disabled={props.updatePending}>
                    {props.updatePending ? "Salvando..." : "Salvar palavra-chave"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={props.onCancelEditKeyword} disabled={props.updatePending}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start gap-1">
                <span className="max-w-xs break-words text-sm font-medium">
                  {t.type === "story_mention" ? "Quem mencionar o perfil em um Story" : t.type === "referral" ? `Campanha: ${t.keyword}` : t.type === "story_reply" && !t.keyword ? "Qualquer resposta a Story" : t.type === "dm_default" ? "Resposta padrão para mensagens sem palavra-chave correspondente" : t.keyword ? `Palavra-chave: ${t.keyword}` : isCommentLike(t.type) ? "Qualquer comentário (sem palavra-chave)" : "Sem palavra-chave — configure antes de ativar"}
                </span>
                {t.type !== "dm_default" && t.type !== "story_mention" && <button type="button" onClick={props.onStartEditKeyword} disabled={props.updatePending}
                  className="text-xs text-primary hover:underline">Editar palavra-chave</button>}
              </div>
            )}
          </div>
        </td>
        <td className="p-4">
          <select
            className="rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
            value={t.flow.name}
            onChange={(e) => {
              const f = props.flows.find((fl) => fl.name === e.target.value);
              if (f) props.onChangeFlow(f.id);
            }}
          >
            <option value={t.flow.name}>{t.flow.name}</option>
            {props.flows
              .filter((f) => f.name !== t.flow.name)
              .map((f) => (
                <option key={f.id} value={f.name}>
                  {f.name}
                </option>
              ))}
          </select>
        </td>
        <td className="p-4">{t.hitCount}</td>
        <td className="p-4">
          <Badge variant={t.active ? "ativo" : "pausado"}>{t.active ? "Ativo" : "Pausado"}</Badge>
        </td>
        <td className="p-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={props.onTest}
              disabled={props.testing}
              className="inline-flex items-center gap-1 rounded p-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-primary"
              title="Verificar configuração e conexão desta automação"
            >
              <FlaskConical size={14} />
              {props.testing ? "Verificando..." : "Verificar"}
            </button>
            <button
              type="button"
              onClick={props.onToggleActive}
              disabled={props.updatePending}
              className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              title={t.active ? "Pausar automação" : "Reativar automação"}
            >
              {t.active ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              onClick={props.onDelete}
              disabled={props.deletePending}
              className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-danger"
              title="Excluir automação"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </td>
      </tr>
      {props.testResult && (
        <tr className="border-b border-border last:border-0 bg-muted/30">
          <td colSpan={7} className="px-4 py-2 text-xs text-muted-foreground">
            {props.testResult.result
              ? <AutomationCheckResult result={props.testResult.result} />
              : <p role="alert" className="text-danger">{props.testResult.message}</p>}
          </td>
        </tr>
      )}
      {expanded && (
        <tr className="border-b border-border bg-muted/20 last:border-0">
          <td colSpan={7} className="p-4">
            {isCommentLike(t.type) && (
              <div className="mb-4 flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Resposta pública no comentário (opcional)
                </label>
                <input
                  ref={publicReplyEditRef}
                  className="w-full max-w-md rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
                  value={publicReplyDraft}
                  placeholder="sem resposta pública configurada"
                  onChange={(e) => setPublicReplyDraft(e.target.value)}
                  onBlur={() => {
                    if (publicReplyDraft !== (t.publicReplyText ?? "")) props.onChangePublicReply(publicReplyDraft);
                  }}
                />
                <VariablePicker
                  variables={BUILTIN_VARIABLES}
                  fieldRef={publicReplyEditRef}
                  value={publicReplyDraft}
                  onChange={setPublicReplyDraft}
                />
              </div>
            )}
            <p className="mb-2 text-xs font-medium text-muted-foreground">Últimos disparos deste trigger</p>
            {!detail && <p className="text-xs text-muted-foreground">Carregando...</p>}
            {detail && detail.flowRuns.length === 0 && (
              <p className="text-xs text-muted-foreground">Ainda não disparou nenhum flow_run.</p>
            )}
            {detail && detail.flowRuns.length > 0 && (
              <ul className="flex flex-col gap-1">
                {detail.flowRuns.map((run) => (
                  <li key={run.id} className="flex items-center justify-between text-xs">
                    <span>{run.contact.name ?? run.contact.username ?? run.contact.igsid}</span>
                    <span className="text-muted-foreground">
                      {run.status} — {new Date(run.createdAt).toLocaleString("pt-BR")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
