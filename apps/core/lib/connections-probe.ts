/**
 * Coleta somente leitura do status ao vivo das 6 integrações da suíte imobOS.
 * - Compatível com Node 24 type-stripping e Next.js TypeScript.
 * - Zero vazamento de segredos, tokens, senhas ou PII.
 */
import fs from "node:fs";

export type LiveConnectionStatus =
  | "healthy"
  | "degraded"
  | "unavailable"
  | "unconfigured"
  | "unverified";

export interface LiveConnectionSnapshot {
  readonly id: string;
  readonly label: string;
  readonly module: string;
  readonly notes: string;
  readonly status: LiveConnectionStatus;
  readonly statusLabel: string;
  readonly detail: string;
  readonly actionHref: string;
  readonly actionLabel: string;
}

export interface LiveConnectionsSummary {
  readonly healthy: number;
  readonly degraded: number;
  readonly unavailable: number;
  readonly unconfigured: number;
  readonly unverified: number;
}

export interface LiveConnectionsResponse {
  readonly checkedAt: string;
  readonly rootDomain: string;
  readonly summary: LiveConnectionsSummary;
  readonly connections: readonly LiveConnectionSnapshot[];
}

export interface NeuralKeyInfo {
  readonly hasApiKey: boolean;
  readonly voice?: string;
}

const DEFAULT_TIMEOUT_MS = 2500;

const STATUS_LABELS: Readonly<Record<LiveConnectionStatus, string>> = {
  healthy: "Conectado",
  degraded: "Atenção",
  unavailable: "Indisponível",
  unconfigured: "Não configurado",
  unverified: "Não verificado",
};

function normalizeRootDomain(raw: string | undefined): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return cleaned || "imobos.win";
}

function buildModuleUrl(subdomain: string, rootDomain: string): string {
  const scheme = rootDomain.endsWith(".local") || rootDomain.startsWith("localhost") ? "http" : "https";
  return `${scheme}://${subdomain}.${rootDomain}/`;
}

export function readImobosStatusToken(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): string {
  const filePath = (env.IMOBOS_STATUS_TOKEN_FILE ?? "").trim();
  if (filePath) {
    try {
      const fromFile = fs.readFileSync(filePath, "utf8").trim();
      if (fromFile) return fromFile;
    } catch {
      /* fallback abaixo */
    }
  }
  return (env.IMOBOS_STATUS_TOKEN ?? "").trim();
}

async function fetchJsonSafe(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json", ...headers },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    let data: Record<string, unknown> | null = null;
    try {
      const parsed = await res.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function parseStatusCode(raw: unknown): LiveConnectionStatus {
  if (raw === "healthy" || raw === "degraded" || raw === "unavailable" || raw === "unconfigured") {
    return raw;
  }
  return "unverified";
}

function makeItem(
  id: string,
  label: string,
  module: string,
  notes: string,
  status: LiveConnectionStatus,
  detail: string,
  actionHref: string,
  actionLabel: string
): LiveConnectionSnapshot {
  return {
    id,
    label,
    module,
    notes,
    status,
    statusLabel: STATUS_LABELS[status],
    detail,
    actionHref,
    actionLabel,
  };
}

export interface CollectLiveConnectionsOptions {
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
  readonly rootDomain?: string;
  readonly neuralConfig?: NeuralKeyInfo;
  readonly timeoutMs?: number;
}

export async function collectLiveConnections(
  options: CollectLiveConnectionsOptions = {}
): Promise<LiveConnectionsResponse> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const token = readImobosStatusToken(env);
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  const crmBase = buildModuleUrl("crm", rootDomain).replace(/\/$/, "");
  const adsBase = buildModuleUrl("ads", rootDomain).replace(/\/$/, "");
  const ofertaBase = buildModuleUrl("oferta", rootDomain).replace(/\/$/, "");
  const studioBase = buildModuleUrl("studio", rootDomain).replace(/\/$/, "");

  const [crmAdapter, madisonHealth, ofertaAdapter, studioHealth] = await Promise.all([
    token
      ? fetchJsonSafe(fetchImpl, `${crmBase}/imobos/v1/connections`, authHeaders, timeoutMs)
      : Promise.resolve({ ok: false, status: 0, data: null }),
    fetchJsonSafe(fetchImpl, `${adsBase}/api/imobos/v1/health`, {}, timeoutMs),
    token
      ? fetchJsonSafe(fetchImpl, `${ofertaBase}/imobos/v1/connections`, authHeaders, timeoutMs)
      : Promise.resolve({ ok: false, status: 0, data: null }),
    fetchJsonSafe(fetchImpl, `${studioBase}/health`, {}, timeoutMs),
  ]);

  // Fallback somente para distinguir módulo online sem token de módulo offline (nunca marca "healthy"!)
  const [crmFallback, ofertaFallback] = await Promise.all([
    crmAdapter.ok ? Promise.resolve(null) : fetchJsonSafe(fetchImpl, `${crmBase}/health`, {}, timeoutMs),
    ofertaAdapter.ok ? Promise.resolve(null) : fetchJsonSafe(fetchImpl, `${ofertaBase}/health`, {}, timeoutMs),
  ]);

  const crmOnlineNoAdapter = !crmAdapter.ok && Boolean(crmFallback?.ok);
  const crmData = crmAdapter.ok ? crmAdapter.data : null;

  // 1. WhatsApp / Evolution GO
  let evoStatus: LiveConnectionStatus;
  let evoDetail: string;
  if (crmData?.whatsapp_evolution && typeof crmData.whatsapp_evolution === "object") {
    const evo = crmData.whatsapp_evolution as Record<string, unknown>;
    evoStatus = parseStatusCode(evo.status);
    const count = Number(evo.configured_count ?? 0);
    const reachable = Boolean(evo.evolution_reachable);
    if (evoStatus === "healthy") {
      evoDetail = `Evolution GO acessível e ${count} instância(s) configurada(s) no CRM.`;
    } else if (evoStatus === "degraded") {
      evoDetail = reachable
        ? "Evolution GO acessível, mas falta configurar a instância no CRM."
        : `${count} instância(s) no CRM, mas o Evolution GO não respondeu agora.`;
    } else {
      evoDetail = "Nenhuma instância WhatsApp / Evolution GO configurada no CRM.";
    }
  } else if (crmOnlineNoAdapter) {
    evoStatus = "degraded";
    evoDetail = "CRM online, mas o adaptador de status não respondeu com credencial válida.";
  } else {
    evoStatus = "unavailable";
    evoDetail = "CRM inacessível no momento para verificar o Evolution GO.";
  }

  // 2. Meta Cloud API (modo manual)
  let metaStatus: LiveConnectionStatus;
  let metaDetail: string;
  if (crmData?.meta_manual && typeof crmData.meta_manual === "object") {
    const meta = crmData.meta_manual as Record<string, unknown>;
    metaStatus = parseStatusCode(meta.status);
    const count = Number(meta.configured_count ?? 0);
    const hasAd = Boolean(meta.has_ad_account);
    const hasCapi = Boolean(meta.has_capi);
    if (metaStatus === "healthy") {
      const extras = [
        hasAd ? "conta de anúncios vinculada" : "sem conta de anúncios",
        hasCapi ? "CAPI ativa" : "CAPI inativa",
      ].join(" · ");
      metaDetail = `${count} instância(s) com token Meta (${extras}).`;
    } else {
      metaDetail = "Nenhum token Meta Cloud API configurado nas instâncias do CRM.";
    }
  } else if (crmOnlineNoAdapter) {
    metaStatus = "degraded";
    metaDetail = "CRM online, mas o adaptador de status não retornou os dados da Meta.";
  } else {
    metaStatus = "unavailable";
    metaDetail = "CRM inacessível no momento para verificar a Meta Cloud API.";
  }

  // 3. Zernio v2 (Lead Ads e CAPI opcional)
  let zernioStatus: LiveConnectionStatus;
  let zernioDetail: string;
  if (crmData?.zernio_v2 && typeof crmData.zernio_v2 === "object") {
    const zernio = crmData.zernio_v2 as Record<string, unknown>;
    zernioStatus = parseStatusCode(zernio.status);
    const count = Number(zernio.configured_count ?? 0);
    const hasWebhook = Boolean(zernio.has_webhook_secret);
    if (zernioStatus === "healthy") {
      zernioDetail = `Zernio ativo em ${count} instância(s) com assinatura de webhook configurada.`;
    } else if (zernioStatus === "degraded") {
      zernioDetail = hasWebhook
        ? "Zernio com configuração parcial no CRM."
        : `Zernio ativo em ${count} instância(s), mas falta o segredo do webhook (Standard Webhooks v1).`;
    } else {
      zernioDetail = "Integração Zernio v2 desativada ou sem chave de API no CRM.";
    }
  } else if (crmOnlineNoAdapter) {
    zernioStatus = "degraded";
    zernioDetail = "CRM online, mas o adaptador de status não retornou o estado do Zernio.";
  } else {
    zernioStatus = "unavailable";
    zernioDetail = "CRM inacessível no momento para verificar o Zernio v2.";
  }

  // 4. Meta Ads e Google Ads (Madison)
  let adsStatus: LiveConnectionStatus;
  let adsDetail: string;
  if (madisonHealth.ok && madisonHealth.data?.ok === true) {
    adsStatus = "healthy";
    adsDetail = `Madison operacional com banco conectado em ads.${rootDomain}.`;
  } else if (madisonHealth.status >= 500 || (madisonHealth.ok && madisonHealth.data?.ok === false)) {
    adsStatus = "degraded";
    adsDetail = `Madison respondeu com alerta (HTTP ${madisonHealth.status || "erro"}).`;
  } else {
    adsStatus = "unavailable";
    adsDetail = `Módulo Anúncios (ads.${rootDomain}) inacessível no momento.`;
  }

  // 5. Telefonia SIP / WebRTC (Oferta Ativa)
  let sipStatus: LiveConnectionStatus;
  let sipDetail: string;
  if (ofertaAdapter.ok && ofertaAdapter.data?.sip_webrtc && typeof ofertaAdapter.data.sip_webrtc === "object") {
    const sip = ofertaAdapter.data.sip_webrtc as Record<string, unknown>;
    sipStatus = parseStatusCode(sip.status);
    sipDetail =
      typeof sip.reason === "string" && sip.reason.trim()
        ? sip.reason.trim()
        : sipStatus === "healthy"
          ? "Asterisk ARI conectado e domínio SIP/WebRTC configurado."
          : "Telefonia SIP/WebRTC com alerta de configuração.";
  } else if (ofertaFallback?.ok) {
    sipStatus = "degraded";
    sipDetail = "Oferta Ativa online, mas o adaptador ARI não respondeu com credencial válida.";
  } else {
    sipStatus = "unavailable";
    sipDetail = `Módulo Prospecção (oferta.${rootDomain}) inacessível no momento.`;
  }

  // 6. Provedores de IA da suíte (Core + CRM + Studio)
  const coreHasGemini = Boolean(options.neuralConfig?.hasApiKey);
  const studioOnline = studioHealth.ok && studioHealth.data?.status === "ok";
  const crmAi =
    crmData?.ai_providers && typeof crmData.ai_providers === "object"
      ? (crmData.ai_providers as Record<string, unknown>)
      : null;
  const crmAiProviders = Array.isArray(crmAi?.providers)
    ? crmAi.providers.filter((p): p is string => typeof p === "string" && p.trim().length > 0)
    : [];
  const hasAnyAiKey = coreHasGemini || crmAiProviders.length > 0;

  let aiStatus: LiveConnectionStatus;
  let aiDetail: string;
  if (hasAnyAiKey && studioOnline) {
    const parts: string[] = [];
    if (coreHasGemini) parts.push("Core/Mobo (Gemini)");
    if (crmAiProviders.length > 0) parts.push(`CRM (${crmAiProviders.join(", ")})`);
    parts.push("Studio online");
    aiStatus = "healthy";
    aiDetail = `Ativos: ${parts.join(" · ")}.`;
  } else if (hasAnyAiKey || studioOnline) {
    const parts: string[] = [];
    if (coreHasGemini) parts.push("Core/Mobo (Gemini ativo)");
    else parts.push("Core/Mobo sem chave Gemini");
    if (crmAiProviders.length > 0) parts.push(`CRM (${crmAiProviders.join(", ")})`);
    parts.push(studioOnline ? "Studio online" : "Studio offline");
    aiStatus = "degraded";
    aiDetail = parts.join(" · ");
  } else {
    aiStatus = "unconfigured";
    aiDetail = "Nenhuma chave de IA detectada no Core/CRM e Studio indisponível.";
  }

  const connections: LiveConnectionSnapshot[] = [
    makeItem(
      "whatsapp-evolution",
      "WhatsApp / Evolution GO",
      "CRM",
      "Canal principal de atendimento. Nenhum segredo armazenado no imobOS Neural.",
      evoStatus,
      evoDetail,
      `${crmBase}/`,
      "Abrir CRM"
    ),
    makeItem(
      "meta-manual",
      "Meta Cloud API (modo manual)",
      "CRM",
      "Configuração manual por página, conta de anúncio, token e CAPI direto.",
      metaStatus,
      metaDetail,
      `${crmBase}/`,
      "Abrir CRM"
    ),
    makeItem(
      "zernio-v2",
      "Zernio v2 (Lead Ads e CAPI opcional)",
      "CRM",
      "Webhook assinado Standard Webhooks v1 e transporte CAPI exclusivo por instância.",
      zernioStatus,
      zernioDetail,
      `${crmBase}/`,
      "Abrir CRM"
    ),
    makeItem(
      "ads-analytics",
      "Meta Ads e Google Ads",
      "Anúncios",
      "Auditoria e visualização consolidada de KPIs e campanhas com aprovação humana.",
      adsStatus,
      adsDetail,
      `${adsBase}/`,
      "Abrir Anúncios"
    ),
    makeItem(
      "sip-webrtc",
      "Telefonia SIP / WebRTC",
      "Prospecção",
      "Operação direta no módulo de telefonia, independente do estado do imobOS Neural.",
      sipStatus,
      sipDetail,
      `${ofertaBase}/`,
      "Abrir Prospecção"
    ),
    makeItem(
      "suite-ai",
      "Provedores de IA da suíte",
      "Transversal",
      "Credenciais mantidas apenas nos backends autorizados e cofre de segredos.",
      aiStatus,
      aiDetail,
      `${studioBase}/`,
      "Abrir Studio"
    ),
  ];

  const summary: LiveConnectionsSummary = connections.reduce<LiveConnectionsSummary>(
    (acc, item) => ({ ...acc, [item.status]: acc[item.status] + 1 }),
    { healthy: 0, degraded: 0, unavailable: 0, unconfigured: 0, unverified: 0 }
  );

  return {
    checkedAt: new Date().toISOString(),
    rootDomain,
    summary,
    connections,
  };
}
