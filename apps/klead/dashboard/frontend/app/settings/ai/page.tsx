"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PageHeaderShell from "@/components/PageHeaderShell";
import {
  fetchAiModelCatalog,
  getAiGlobalConfig,
  updateAiGlobalConfig,
  type AiCatalogResult,
  type AiGlobalConfig,
} from "@/lib/api";

const DEFAULT_MODELS: Record<string, string[]> = {
  gemini: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
  openai: ["gpt-4.1-nano", "gpt-5.5"],
  anthropic: ["claude-sonnet-4-20250514"],
  groq: ["openai/gpt-oss-120b"],
};

const PROVIDER_LABEL: Record<string, string> = {
  gemini: "Google Gemini (principal)",
  openai: "OpenAI",
  anthropic: "Anthropic",
  groq: "Groq (histórico)",
};

const PROVIDER_PLACEHOLDER: Record<string, string> = {
  gemini: "AIza...",
  openai: "sk-proj-...",
  anthropic: "sk-ant-...",
  groq: "gsk_...",
};

function keyOfProvider(form: AiGlobalConfig, provider: string): string {
  if (provider === "gemini") return form.key_gemini || "";
  if (provider === "anthropic") return form.key_anthropic || "";
  if (provider === "groq") return form.key_groq || "";
  return form.key_openai || "";
}

function isMasked(value: string): boolean {
  return value.startsWith("********");
}

export default function AiSettingsPage() {
  const [form, setForm] = useState<AiGlobalConfig>({
    llm_provider: "gemini",
    llm_model: "gemini-3.8-flash",
    llm_api_key: "",
    key_gemini: "",
    key_openai: "",
    key_anthropic: "",
    key_groq: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalog, setCatalog] = useState<AiCatalogResult | null>(null);
  const [catalogNotice, setCatalogNotice] = useState("");
  const catalogReqSeqRef = useRef(0);
  const lastAutoCatalogKeyRef = useRef("");

  const loadCatalog = useCallback(
    async (provider: string, rawKey: string, forceRefresh: boolean) => {
      const seq = ++catalogReqSeqRef.current;
      setCatalogLoading(true);
      if (forceRefresh) {
        setCatalogNotice("");
        setError("");
      }
      try {
        const apiKeyToSend = rawKey && !isMasked(rawKey) ? rawKey.trim() : "";
        const result = await fetchAiModelCatalog({
          provider,
          api_key: apiKeyToSend,
          force_refresh: forceRefresh,
        });
        if (seq !== catalogReqSeqRef.current) return;
        setCatalog(result);
        if (result.status === "ok") {
          setError("");
          setForm((prev) => {
            if (prev.llm_provider === provider && prev.llm_model && !result.models.includes(prev.llm_model)) {
              setCatalogNotice(
                `O modelo salvo (${prev.llm_model}) não apareceu na conta. Sua escolha foi mantida até você selecionar outro modelo abaixo.`,
              );
              return prev;
            }
            setCatalogNotice(
              `${result.compatibleCount} modelo(s) compatível(is) carregado(s) em ${result.pagesFetched} página(s).`,
            );
            if (prev.llm_provider === provider && !prev.llm_model && result.models.length > 0) {
              return { ...prev, llm_model: result.models[0] };
            }
            return prev;
          });
        } else if (result.status === "missing_key") {
          setCatalogNotice("");
          if (forceRefresh) {
            setError(result.error || "Configure a chave de API do provedor antes de atualizar o catálogo de modelos.");
          }
        } else {
          setCatalogNotice("");
          setError(result.error || "Não foi possível carregar modelos compatíveis para esta chave.");
        }
      } catch (err) {
        if (seq !== catalogReqSeqRef.current) return;
        if (forceRefresh) {
          setError(err instanceof Error ? err.message : "Erro ao consultar catálogo de modelos.");
        }
      } finally {
        if (seq === catalogReqSeqRef.current) {
          setCatalogLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    getAiGlobalConfig()
      .then((data) => {
        // Preserva integralmente o provedor e o modelo já salvos.
        setForm((prev) => ({ ...prev, ...data }));
      })
      .catch(() => setError("Não foi possível carregar a configuração de IA."))
      .finally(() => setLoading(false));
  }, []);

  const activeKey = keyOfProvider(form, form.llm_provider);

  useEffect(() => {
    if (loading) return;
    const trimmed = activeKey.trim();
    const canQuery = isMasked(trimmed) || trimmed.length >= 20;
    if (!canQuery) return;
    const sig = `${form.llm_provider}:${trimmed}`;
    if (lastAutoCatalogKeyRef.current === sig) return;
    const timer = setTimeout(() => {
      lastAutoCatalogKeyRef.current = sig;
      void loadCatalog(form.llm_provider, trimmed, false);
    }, 700);
    return () => clearTimeout(timer);
  }, [loading, form.llm_provider, activeKey, loadCatalog]);

  const setActiveKey = (value: string) => {
    if (form.llm_provider === "gemini") setForm({ ...form, key_gemini: value, llm_api_key: value });
    else if (form.llm_provider === "anthropic") setForm({ ...form, key_anthropic: value, llm_api_key: value });
    else if (form.llm_provider === "groq") setForm({ ...form, key_groq: value, llm_api_key: value });
    else setForm({ ...form, key_openai: value, llm_api_key: value });
  };

  const handleProvider = (provider: string) => {
    setCatalog(null);
    setCatalogNotice("");
    setError("");
    const suggestions = DEFAULT_MODELS[provider] || [];
    setForm({
      ...form,
      llm_provider: provider,
      llm_model: suggestions[0] || "",
      llm_api_key: keyOfProvider(form, provider),
    });
  };

  const handleRefreshCatalog = async () => {
    const trimmed = activeKey.trim();
    lastAutoCatalogKeyRef.current = `${form.llm_provider}:${trimmed}`;
    await loadCatalog(form.llm_provider, trimmed, true);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const res = await updateAiGlobalConfig(form);
      if (res.ok) {
        const { ok, ...config } = res;
        void ok;
        setForm((prev) => ({ ...prev, ...config }));
        setSaved(true);
        setTimeout(() => setSaved(false), 2200);
      } else {
        setError(res.detail || "Erro ao salvar.");
      }
    } catch {
      setError("Erro de conexão ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const activeCatalog = catalog && catalog.provider === form.llm_provider ? catalog : null;
  const incompatibleModels = activeCatalog ? activeCatalog.items.filter((item) => !item.compatible) : [];
  const baseModels =
    activeCatalog && activeCatalog.status === "ok"
      ? activeCatalog.models
      : DEFAULT_MODELS[form.llm_provider] || [];
  const modelOptions = Array.from(new Set([form.llm_model, ...baseModels].filter(Boolean)));
  const savedMissing = Boolean(
    activeCatalog &&
      activeCatalog.status === "ok" &&
      form.llm_model &&
      !activeCatalog.models.includes(form.llm_model),
  );

  return (
    <div className="min-h-screen bg-[#F0EDE8]">
      <PageHeaderShell maxWidthClassName="max-w-4xl">
        <div className="text-center">
          <h1 className="text-[#1A1410] text-lg font-bold leading-tight">IA Global</h1>
          <p className="text-[#6B5E55] text-[12px] mt-0.5">
            Configuração central usada por Inbox SDR, resumo, follow-up e qualificação (instâncias antigas preservam a própria chave).
          </p>
        </div>
      </PageHeaderShell>

      <main className="max-w-4xl mx-auto px-6 py-6">
        <div className="bg-[#E8E4DF] rounded-2xl border border-[#D4CFC9] p-6">
          {loading ? (
            <p className="text-[#6B5E55] text-sm">Carregando...</p>
          ) : (
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-semibold text-[#6B5E55] uppercase tracking-wide mb-2">
                  Provedor principal
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.keys(PROVIDER_LABEL).map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => handleProvider(provider)}
                      className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                        form.llm_provider === provider
                          ? "bg-[#CC3300] border-[#CC3300] text-[#F0EDE8]"
                          : "bg-[#F0EDE8] border-[#D4CFC9] text-[#6B5E55] hover:text-[#1A1410]"
                      }`}
                    >
                      {PROVIDER_LABEL[provider]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="block text-xs font-semibold text-[#6B5E55] uppercase tracking-wide">
                    Modelo padrão
                  </label>
                  <button
                    type="button"
                    onClick={handleRefreshCatalog}
                    disabled={catalogLoading}
                    className="text-xs font-semibold text-[#CC3300] hover:text-[#991F00] disabled:opacity-50"
                  >
                    {catalogLoading ? "Consultando catálogo..." : "Atualizar catálogo de modelos"}
                  </button>
                </div>
                <select
                  value={form.llm_model}
                  onChange={(event) => setForm({ ...form, llm_model: event.target.value })}
                  className="w-full bg-[#F0EDE8] border border-[#D4CFC9] rounded-xl px-4 py-3 text-sm text-[#1A1410] outline-none focus:border-[#CC3300]"
                >
                  {modelOptions.map((model) => (
                    <option key={model} value={model}>
                      {model}
                      {savedMissing && model === form.llm_model ? " (salvo — ausente nesta conta)" : ""}
                    </option>
                  ))}
                </select>
                {catalogNotice && (
                  <p className="text-[#6B5E55] text-xs mt-2">{catalogNotice}</p>
                )}
                {incompatibleModels.length > 0 && (
                  <details className="text-xs text-[#6B5E55] mt-2">
                    <summary className="cursor-pointer">
                      Outros modelos da conta ({incompatibleModels.length} incompatível(is) com chat SDR)
                    </summary>
                    <ul className="mt-1 space-y-1 pl-4">
                      {incompatibleModels.map((item) => (
                        <li key={item.id}>
                          <span className="font-mono">{item.id}</span> ({item.modality}: {item.incompatibilityReason || "incompatível"})
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6B5E55] uppercase tracking-wide mb-2">
                  Chave {PROVIDER_LABEL[form.llm_provider] || form.llm_provider}
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-form-type="other"
                  value={activeKey}
                  onChange={(event) => setActiveKey(event.target.value)}
                  placeholder={PROVIDER_PLACEHOLDER[form.llm_provider] || "Chave de API"}
                  className="secret-input api-key-input w-full bg-[#F0EDE8] border border-[#D4CFC9] rounded-xl px-4 py-3 text-sm text-[#1A1410] placeholder-[#3D4F5A] outline-none focus:border-[#CC3300]"
                />
                <p className="text-[#6B5E55] text-xs mt-2">
                  Instâncias que já possuem chave própria continuam usando a chave e o provedor delas. A consulta de catálogo usa apenas GET /models, sem geração paga nem troca automática de provedor.
                </p>
              </div>

              {error && <p className="text-[#B91C1C] text-sm">{error}</p>}
              {saved && <p className="text-[#CC3300] text-sm font-semibold">Configuração global salva.</p>}

              <button
                onClick={handleSave}
                disabled={saving}
                className="w-full bg-[#CC3300] hover:bg-[#991F00] disabled:bg-[#CC3300]/40 text-[#F0EDE8] font-bold py-3 rounded-xl text-sm transition-colors"
              >
                {saving ? "Salvando..." : "Salvar IA Global"}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
