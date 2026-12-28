"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AI_MODELS, AI_PROVIDERS, DEFAULT_AI_PROVIDER, FLOW_ENTRY_OPTIONS, type AICatalogResult, type FlowEntryMode, type AIProvider } from "@dmflow/flow-core";
import { api } from "@/lib/api";
import { aiKeyScope, readAIKey, saveAIKey } from "@/lib/ai-keys";
import { Button } from "@/components/ui/button";
import { KeyRound, Mic, MicOff } from "lucide-react";

type Progress = { id: string; phase: string; error?: string; flow?: { id: string } | null };
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
const phases: Record<string, string> = { sending: "Solicitando geração…", generating: "Gerando…", validating: "Validando…", saving: "Salvando rascunho…", completed: "Concluído. Abrindo o editor…" };
const providers = [...AI_PROVIDERS];
const providerNames: Record<AIProvider, string> = { gemini: "Google Gemini", openai: "OpenAI", anthropic: "Anthropic" };
export function AIFlowCreator() {
  const router = useRouter(), client = useQueryClient();
  const [open, setOpen] = useState(false), [provider, setProvider] = useState<AIProvider>(DEFAULT_AI_PROVIDER), [model, setModel] = useState<string>(AI_MODELS[DEFAULT_AI_PROVIDER][0]);
  const [keyDraft, setKeyDraft] = useState(""), [description, setDescription] = useState("");
  const [entryMode, setEntryMode] = useState<FlowEntryMode>("auto");
  const entry = FLOW_ENTRY_OPTIONS.find(option => option.value === entryMode)!;
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null), [progress, setProgress] = useState<Progress | null>(null);
  const [checking, setChecking] = useState(false), [catalog, setCatalog] = useState<AICatalogResult | null>(null);
  const [savedProviders, setSavedProviders] = useState<AIProvider[]>([]);
  const [speechSupported, setSpeechSupported] = useState(false), [listening, setListening] = useState(false);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const dictation = useRef({ active: false, stopping: false, text: "", session: "" });
  const keySaved = savedProviders.includes(provider);
  const keyRevision = useRef(0), selectionRestored = useRef(false);
  const request = useRef<{ signature: string; key: string } | null>(null), busyRef = useRef(false);
  const active = !!progress && !["completed", "failed"].includes(progress.phase);
  useEffect(() => {
    setSpeechSupported(Boolean((window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition));
  }, []);
  useEffect(() => {
    if (!open) { dictation.current.active = false; dictation.current.stopping = false; recognition.current?.stop(); setListening(false); }
  }, [open]);
  useEffect(() => () => { dictation.current.active = false; dictation.current.stopping = false; recognition.current?.stop(); }, []);
  useEffect(() => {
    let cancelled = false;
    const revision = keyRevision.current;
    setKeyDraft(""); setCatalog(null); setNotice(null);
    void Promise.all(providers.map(async item => ({ provider: item, saved: !!await readAIKey(item) }))).then(values => {
      if (cancelled || revision !== keyRevision.current) return;
      const saved = values.filter(item => item.saved).map(item => item.provider);
      setSavedProviders(saved);
      let selected = provider;
      if (!selectionRestored.current) {
        selectionRestored.current = true;
        let preferred: { provider?: AIProvider; model?: string } = {};
        try { preferred = JSON.parse(localStorage.getItem(`dmflow-ai-selection:${aiKeyScope()}`) ?? "{}"); } catch {}
        selected = preferred && providers.includes(preferred.provider as AIProvider) ? preferred.provider! : saved[0] ?? DEFAULT_AI_PROVIDER;
        setProvider(selected);
        const savedModel = typeof preferred?.model === "string" && preferred.model.trim() ? preferred.model.trim() : "";
        setModel(savedModel || AI_MODELS[selected][0]);
      }
    }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [provider, open]);
  function rememberSelection(nextProvider: AIProvider, nextModel: string) {
    try { localStorage.setItem(`dmflow-ai-selection:${aiKeyScope()}`, JSON.stringify({ provider: nextProvider, model: nextModel })); } catch {}
  }
  useEffect(() => {
    try {
      const scope = aiKeyScope();
      const reserved = sessionStorage.getItem(`dmflow-generation-request:${scope}`);
      if (reserved) { const value = JSON.parse(reserved); if (typeof value.signature === "string" && typeof value.key === "string") request.current = value; }
      const id = sessionStorage.getItem(`dmflow-generation:${scope}`); if (id) setProgress({ id, phase: "generating" });
    } catch { /* no local session */ }
  }, []);
  useEffect(() => {
    if (!progress?.id || !active) return;
    let cancelled = false; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await api.get<Progress>(`/flow-ai/generations/${progress.id}`);
        if (cancelled) return;
        setProgress(result);
        if (result.phase === "failed") { setOpen(true); setError(result.error ?? "Não foi possível gerar."); busyRef.current = false; }
        if (result.phase === "completed" && result.flow) {
          try { sessionStorage.removeItem(`dmflow-generation:${aiKeyScope()}`); sessionStorage.removeItem(`dmflow-generation-request:${aiKeyScope()}`); } catch {}
          client.invalidateQueries({ queryKey: ["flows"] }); router.push(`/flows/${result.flow.id}`); return;
        }
        if (!["failed", "completed"].includes(result.phase)) timer = setTimeout(poll, 1000);
      } catch { if (!cancelled) { setError("Conexão interrompida; tentando acompanhar a mesma geração, sem criar outra."); timer = setTimeout(poll, 3000); } }
    };
    void poll(); return () => { cancelled = true; clearTimeout(timer); };
  }, [progress?.id, active, client, router]);
  const key = async () => {
    if (keyDraft.trim()) { keyRevision.current++; await saveAIKey(provider, keyDraft); setSavedProviders(current => [...new Set([...current, provider])]); rememberSelection(provider, model); const value = keyDraft.trim(); setKeyDraft(""); return value; }
    return readAIKey(provider);
  };
  async function saveKeyOnly() {
    setChecking(true); setError(null); setNotice(null);
    try { if (!await key()) throw new Error("Informe a chave do provedor."); setNotice("Chave salva e gravação confirmada neste navegador. Você pode verificar os modelos quando quiser."); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar a chave."); }
    finally { setChecking(false); }
  }
  async function removeKey() {
    setChecking(true); setError(null);
    try { keyRevision.current++; await saveAIKey(provider, ""); setSavedProviders(current => current.filter(item => item !== provider)); setKeyDraft(""); setCatalog(null); setNotice("Chave removida deste navegador."); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível remover a chave."); }
    finally { setChecking(false); }
  }
  async function checkModels() {
    setChecking(true); setError(null); setNotice(null);
    try {
      const value = await key(); if (!value) throw new Error("Informe a chave do provedor.");
      const result = await api.post<AICatalogResult>("/flow-ai/models", { provider, forceRefresh: true }, { "X-Flow-AI-Key": value });
      setCatalog(result);
      if (result.status === "empty_catalog" || result.compatibleCount === 0) {
        setNotice("Nenhum modelo compatível foi retornado pela API para esta chave.");
      } else if (!model) {
        setModel(result.models[0]);
        rememberSelection(provider, result.models[0]);
        setNotice(`Chave salva neste navegador. ${result.compatibleCount} modelo(s) compatível(is) carregado(s) em ${result.pagesFetched} página(s).`);
      } else if (!result.models.includes(model)) {
        setNotice(`O modelo salvo (${model}) não está disponível ou foi descontinuado nesta conta. Escolha outro modelo listado abaixo.`);
      } else {
        setNotice(`Chave salva neste navegador. ${result.compatibleCount} modelo(s) compatível(is) carregado(s) em ${result.pagesFetched} página(s).`);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao verificar chave."); }
    finally { setChecking(false); }
  }
  async function generate(input = description) {
    if (input.trim().length < 20) { setError("Descreva o fluxo com pelo menos 20 caracteres."); return; }
    if (busyRef.current || active) return;
    busyRef.current = true; setError(null); setNotice(null);
    try {
      const value = await key(); if (!value) throw new Error("Configure a chave do provedor neste navegador.");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([input.trim(), provider, model, entryMode])));
      const signature = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (request.current?.signature !== signature) request.current = { signature, key: crypto.randomUUID() };
      try { sessionStorage.setItem(`dmflow-generation-request:${aiKeyScope()}`, JSON.stringify(request.current)); } catch {}
      setProgress({ id: "", phase: "sending" });
      const result = await api.post<Progress>("/flow-ai/generations", { description: input.trim(), entryMode, provider, model, requestKey: request.current!.key }, { "X-Flow-AI-Key": value });
      setProgress({ ...result, phase: "generating" });
      try { sessionStorage.setItem(`dmflow-generation:${aiKeyScope()}`, result.id); } catch {}
    } catch (e) { setProgress(null); busyRef.current = false; setError(e instanceof Error ? e.message : "Não foi possível gerar."); }
  }
  function toggleDictation() {
    if (dictation.current.stopping) return;
    if (dictation.current.active) {
      dictation.current.active = false;
      dictation.current.stopping = true;
      recognition.current?.stop();
      return;
    }
    const SpeechRecognition = (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const instance = new SpeechRecognition();
    dictation.current = { active: true, stopping: false, text: description.trim(), session: "" };
    instance.lang = "pt-BR"; instance.continuous = true; instance.interimResults = true;
    const combined = () => [dictation.current.text, dictation.current.session].filter(Boolean).join(" ").slice(0, 6000);
    instance.onresult = event => {
      dictation.current.session = Array.from(event.results).map(result => result[0].transcript.trim()).filter(Boolean).join(" ");
      setDescription(combined());
    };
    instance.onerror = event => {
      if (event.error === "no-speech") return;
      dictation.current.active = false; dictation.current.stopping = false;
      setListening(false);
      if (event.error !== "aborted") setError("Não foi possível captar a fala. Confira a permissão do microfone e tente novamente.");
    };
    instance.onend = () => {
      const text = combined();
      dictation.current.text = text; dictation.current.session = "";
      setDescription(text);
      if (dictation.current.active) {
        try { instance.start(); } catch { dictation.current.active = false; setListening(false); setError("O microfone foi interrompido. Toque nele para continuar."); }
        return;
      }
      setListening(false);
      dictation.current.stopping = false;
    };
    recognition.current = instance;
    try { instance.start(); setError(null); setListening(true); }
    catch { dictation.current.active = false; setListening(false); setError("Não foi possível iniciar o microfone. Tente novamente."); }
  }
  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}><span>{active ? "Criar com IA · em andamento" : "Criar com IA"}</span>{savedProviders.length > 0 && <KeyRound size={16} className="text-success" aria-label="Chave de IA salva neste navegador" />}</Button>
    {open && <section role="dialog" aria-modal="true" aria-label="Criar fluxo com IA" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 overflow-auto rounded-lg border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Criar fluxo com IA</h2><Button variant="ghost" onClick={() => setOpen(false)}>Fechar</Button></div>
        <p className="text-sm text-muted-foreground">Escolha como a conversa começa e descreva o que você quer alcançar. A IA cria as mensagens e os caminhos para você revisar. Depois, adicione mídias e URLs, ajuste o nome e salve — os campos pendentes podem ser completados mais tarde.</p>
        <fieldset disabled={active || listening || checking} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Como a conversa começa?</legend>
          <div role="radiogroup" aria-label="Entrada da conversa" className="grid gap-2 sm:grid-cols-2">
            {FLOW_ENTRY_OPTIONS.map((option, index) => <button key={option.value} type="button" role="radio" aria-checked={entryMode === option.value} tabIndex={entryMode === option.value ? 0 : -1} onClick={() => setEntryMode(option.value)} onKeyDown={event => {
              const offset = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 0;
              if (!offset) return;
              event.preventDefault();
              const next = (index + offset + FLOW_ENTRY_OPTIONS.length) % FLOW_ENTRY_OPTIONS.length;
              setEntryMode(FLOW_ENTRY_OPTIONS[next].value);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
            }} className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${entryMode === option.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}>{option.label}</button>)}
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">{entry.hint}</p>
          <details className="text-xs text-muted-foreground"><summary className="cursor-pointer text-primary">Ver exemplo de descrição</summary><p className="mt-2 rounded border border-border p-2">{entry.example}</p></details>
          <details className="text-xs text-muted-foreground"><summary className="cursor-pointer text-primary">E Stories, lives e anúncios?</summary><p className="mt-2">Essas entradas, menções, links de referência e novos seguidores ainda não têm gatilhos dedicados aqui. A IA conhece essas situações e orienta uma alternativa disponível quando o pedido depender delas.</p></details>
          <p className="text-xs text-muted-foreground">Você conecta o gatilho separadamente, depois de revisar e salvar o fluxo.</p>
        </fieldset>
        <p className="text-xs text-muted-foreground">A geração não ativa gatilhos nem envia mensagens. Se faltar uma informação indispensável além das mídias, a IA pedirá que você complete a descrição.</p>
        <label className="text-sm">Provedor<select disabled={active || checking} className="mt-1 w-full rounded border border-border bg-background p-2" value={provider} onChange={e => { const next = e.target.value as AIProvider; keyRevision.current++; selectionRestored.current = true; setCatalog(null); setProvider(next); setModel(AI_MODELS[next][0]); rememberSelection(next, AI_MODELS[next][0]); }}><option value="gemini">Google Gemini (principal)</option><option value="openai">OpenAI (opcional)</option><option value="anthropic">Anthropic (opcional)</option></select></label>
        <label className="text-sm"><span>{keySaved ? "Chave de API (salva neste navegador)" : "Chave de API"}</span><input disabled={active || checking} autoComplete="off" type="password" className="mt-1 w-full rounded border border-border bg-background p-2" value={keyDraft} onChange={e => setKeyDraft(e.target.value)} placeholder={keySaved ? "Preencha para substituir" : "Chave do provedor selecionado"} /></label>
        <p className="text-xs text-muted-foreground">Armazenada no IndexedDB por usuário e workspace neste navegador. Não sincroniza entre dispositivos. Scripts desta aplicação podem acessá-la. O backend recebe a chave apenas para consultar o provedor, sem persistir ou registrar.</p>
        {keySaved && <p role="status" className="flex items-center gap-2 text-sm text-success"><KeyRound size={16} aria-hidden="true" />Chave salva neste navegador para {providerNames[provider]}</p>}
        <div className="flex flex-wrap gap-2"><Button size="sm" disabled={active || checking || !keyDraft.trim()} onClick={() => void saveKeyOnly()}>Salvar chave</Button><Button size="sm" variant="secondary" disabled={active || checking} onClick={() => void checkModels()}>{checking ? "Aguarde…" : "Verificar modelos"}</Button><Button size="sm" variant="ghost" disabled={active || checking || !keySaved} onClick={() => void removeKey()}>Remover chave</Button></div>
        <label className="text-sm">Modelo<select disabled={active} className="mt-1 w-full rounded border border-border bg-background p-2" value={model} onChange={e => { setModel(e.target.value); rememberSelection(provider, e.target.value); }}>
          {catalog === null ? (
            [...new Set([model, ...AI_MODELS[provider]].filter(Boolean))].map(id => (
              <option key={id} value={id}>{id}</option>
            ))
          ) : (
            <>
              {model && !catalog.models.includes(model) && (
                <option value={model} disabled>{model} (indisponível ou descontinuado para esta chave)</option>
              )}
              {catalog.compatibleCount > 0 && (
                <optgroup label={`Modelos compatíveis (${catalog.compatibleCount})`}>
                  {catalog.items.filter(item => item.compatible).map(item => (
                    <option key={item.id} value={item.id}>{item.id}</option>
                  ))}
                </optgroup>
              )}
              {catalog.items.some(item => !item.compatible) && (
                <optgroup label="Outros modelos da conta (não compatíveis)">
                  {catalog.items.filter(item => !item.compatible).map(item => (
                    <option key={item.id} value={item.id} disabled>{`${item.id} (${item.modality}: ${item.incompatibilityReason ?? "não compatível"})`}</option>
                  ))}
                </optgroup>
              )}
            </>
          )}
        </select></label>
        <p className="text-xs text-muted-foreground">Catálogo dinâmico completo paginado diretamente da API do provedor (sem teto fixo de modelos). Clique em &quot;Verificar modelos&quot; para atualizar a lista da sua conta; nenhuma geração paga é feita ao listar.</p>
        <div className="text-sm"><label htmlFor="ai-flow-description">Como deve funcionar?</label><div className="relative mt-1"><textarea id="ai-flow-description" disabled={active || listening} minLength={20} maxLength={6000} rows={5} className="w-full rounded border border-border bg-background p-2 pr-12" value={description} onChange={e => setDescription(e.target.value)} placeholder="Pergunte nome e interesse. Para orçamento, peça telefone; para informações, envie uma explicação. Use tags por interesse." /><Button type="button" variant="ghost" size="sm" disabled={active || !speechSupported} aria-label={!speechSupported ? "Ditado por voz indisponível neste navegador" : listening ? "Parar e transcrever" : "Ditado por voz"} aria-pressed={listening} title={!speechSupported ? "Ditado por voz indisponível neste navegador" : listening ? "Parar e transcrever" : "Falar para preencher"} onClick={toggleDictation} className="absolute right-1 top-1 h-10 w-10 p-0">{listening ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}</Button></div><p aria-live="polite" className="mt-1 text-xs text-muted-foreground">{listening ? "Ouvindo… fale sua descrição. Toque novamente no microfone para transcrever. Confira o texto antes de construir o fluxo." : speechSupported ? "Toque no microfone para ditar sua descrição em português." : "Ditado por voz indisponível neste navegador."}</p></div>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {progress && <p role="status" className="text-sm">{phases[progress.phase] ?? (progress.phase === "failed" ? "Geração encerrada sem criar fluxo." : progress.phase)}</p>}
        <div className="flex gap-2"><Button disabled={active || listening || checking || !model || description.trim().length < 20 || (!keySaved && !keyDraft.trim()) || (catalog !== null && !catalog.models.includes(model))} onClick={() => void generate()}>Construir fluxo</Button>{progress?.phase === "failed" && <Button variant="secondary" onClick={() => { request.current = null; setProgress(null); setError(null); }}>Nova solicitação</Button>}</div>
      </div>
    </section>}
  </>;
}
