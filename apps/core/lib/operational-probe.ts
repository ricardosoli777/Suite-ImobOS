/**
 * Coleta operacional somente leitura para o assistente Mobo (imobOS Neural).
 * - Compatível com Node 24 type-stripping (somente `import type`, sem enums).
 * - Zero acesso direto a bancos de dados externos (`directDbAccess: false`).
 * - Zero vazamento de segredos, tokens, telefones, e-mails ou IDs completos.
 */
import fs from "node:fs";

function readStatusToken(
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

export interface OperationalProbeOptions {
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
  readonly rootDomain?: string;
  readonly timeoutMs?: number;
}

export interface ProactiveAlert {
  readonly module: "crm" | "ads" | "studio";
  readonly severity: "high" | "medium" | "info";
  readonly text: string;
}

export interface OperationalResult {
  readonly ok: boolean;
  readonly disponivel: boolean;
  readonly checkedAt: string;
  readonly error?: string;
  readonly data?: Record<string, unknown>;
}

const DEFAULT_TIMEOUT_MS = 4000;

function normalizeRootDomain(raw: string | undefined): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return cleaned || "imobos.win";
}

function moduleBaseUrl(subdomain: string, rootDomain: string): string {
  const scheme = rootDomain.endsWith(".local") || rootDomain.startsWith("localhost") ? "http" : "https";
  return `${scheme}://${subdomain}.${rootDomain}`;
}

async function fetchWithBearer(
  url: string,
  options: OperationalProbeOptions = {}
): Promise<OperationalResult> {
  const checkedAt = new Date().toISOString();
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const token = readStatusToken(env);
  if (!token) {
    return {
      ok: false,
      disponivel: false,
      checkedAt,
      error: "Token interno IMOBOS_STATUS_TOKEN não configurado neste ambiente.",
    };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !parsed || typeof parsed !== "object") {
      return {
        ok: false,
        disponivel: false,
        checkedAt,
        error: `Módulo respondeu HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      disponivel: parsed.disponivel !== false,
      checkedAt,
      data: parsed,
    };
  } catch {
    return {
      ok: false,
      disponivel: false,
      checkedAt,
      error: "Tempo limite ou falha de conexão com o módulo.",
    };
  }
}

export async function fetchLeadsSummary(
  params: { hours?: number; instanceId?: string } = {},
  options: OperationalProbeOptions = {}
): Promise<OperationalResult> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  const hours = Math.max(1, Math.min(168, Math.round(Number(params.hours) || 24)));
  const qs = new URLSearchParams({ hours: String(hours) });
  if (params.instanceId?.trim()) qs.set("instance_id", params.instanceId.trim());
  return fetchWithBearer(`${moduleBaseUrl("crm", rootDomain)}/imobos/v1/leads-summary?${qs.toString()}`, options);
}

export async function fetchAdsSummary(
  params: { datePreset?: string; instanceId?: string } = {},
  options: OperationalProbeOptions = {}
): Promise<OperationalResult> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  const allowed = new Set(["today", "yesterday", "last_7d", "last_14d", "last_30d"]);
  const preset = params.datePreset && allowed.has(params.datePreset) ? params.datePreset : "last_7d";
  const qs = new URLSearchParams({ date_preset: preset });
  if (params.instanceId?.trim()) qs.set("instance_id", params.instanceId.trim());
  return fetchWithBearer(`${moduleBaseUrl("crm", rootDomain)}/imobos/v1/ads-summary?${qs.toString()}`, options);
}

export async function fetchContentSummary(
  params: { sync?: boolean } = {},
  options: OperationalProbeOptions = {}
): Promise<OperationalResult> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  const qs = new URLSearchParams({ sincronizar: params.sync ? "1" : "0" });
  return fetchWithBearer(`${moduleBaseUrl("studio", rootDomain)}/imobos/v1/content-summary?${qs.toString()}`, options);
}

export async function collectExecutiveBriefing(
  params: { hours?: number; datePreset?: string; sync?: boolean } = {},
  options: OperationalProbeOptions = {}
): Promise<{
  ok: boolean;
  checkedAt: string;
  leads: OperationalResult;
  ads: OperationalResult;
  content: OperationalResult;
  alertas_proativos: ProactiveAlert[];
  resumo_falado: string;
}> {
  const checkedAt = new Date().toISOString();
  const [leads, ads, content] = await Promise.all([
    fetchLeadsSummary({ hours: params.hours ?? 24 }, options),
    fetchAdsSummary({ datePreset: params.datePreset ?? "last_7d" }, options),
    fetchContentSummary({ sync: params.sync !== false }, options),
  ]);

  const alertas: ProactiveAlert[] = [];
  const frases: string[] = [];

  if (leads.ok && leads.data) {
    const novosHoje = Number(leads.data.novos_hoje ?? 0);
    const novosPeriodo = Number(leads.data.novos_periodo ?? 0);
    const semAtrib = Number(leads.data.sem_atribuicao_periodo ?? 0);
    frases.push(
      novosHoje > 0
        ? `${novosHoje} lead(s) novo(s) hoje (${novosPeriodo} nas últimas ${Number(leads.data.hours ?? 24)}h).`
        : `Nenhum lead novo hoje (${novosPeriodo} nas últimas ${Number(leads.data.hours ?? 24)}h).`
    );
    if (semAtrib > 0) {
      alertas.push({
        module: "crm",
        severity: "high",
        text: `${semAtrib} lead(s) novo(s) aguardando atribuição no CRM.`,
      });
    }
  } else {
    frases.push("CRM indisponível para checar leads agora.");
  }

  if (ads.ok && ads.data && ads.data.configurado && ads.data.disponivel) {
    const best = ads.data.melhor_anuncio as Record<string, unknown> | null;
    const worst = ads.data.pior_anuncio_alerta as Record<string, unknown> | null;
    if (best && typeof best === "object") {
      const name = String(best.ad_name ?? "");
      if (best.sem_leads_ainda) {
        frases.push(`Sem leads nos anúncios ativos no período; destaque de cliques: "${name}".`);
      } else {
        const cpl = best.cpl != null ? `R$ ${Number(best.cpl).toFixed(2).replace(".", ",")}` : "n/d";
        frases.push(`Melhor anúncio: "${name}" (${Number(best.leads ?? 0)} lead(s), CPL ${cpl}).`);
        alertas.push({
          module: "ads",
          severity: "info",
          text: `Melhor anúncio: "${name}" com ${Number(best.leads ?? 0)} lead(s) a CPL ${cpl}.`,
        });
      }
    }
    if (worst && typeof worst === "object") {
      const wName = String(worst.ad_name ?? "");
      const wMsg =
        worst.motivo === "spend_sem_lead"
          ? `Anúncio "${wName}" gastou R$ ${Number(worst.spend ?? 0).toFixed(2).replace(".", ",")} sem leads.`
          : `Anúncio "${wName}" com CPL acima da média (R$ ${Number(worst.cpl ?? 0).toFixed(2).replace(".", ",")}).`;
      alertas.push({ module: "ads", severity: "high", text: wMsg });
    }
  }

  if (content.ok && content.data) {
    const hoje = (content.data.hoje as Record<string, unknown> | undefined) ?? {};
    const porTurno = (hoje.por_turno as Record<string, Record<string, unknown>> | undefined) ?? {};
    const manhaPub = Number(porTurno.manha?.publicados ?? 0);
    const manhaAg = Number(porTurno.manha?.agendados ?? 0);
    const tardePub = Number(porTurno.tarde?.publicados ?? 0);
    const tardeAg = Number(porTurno.tarde?.agendados ?? 0);
    frases.push(
      `Conteúdo hoje: manhã ${manhaPub} publicado(s)/${manhaAg} agendado(s), tarde ${tardePub} publicado(s)/${tardeAg} agendado(s).`
    );
    const studioAlertas = Array.isArray(content.data.alertas) ? content.data.alertas : [];
    for (const a of studioAlertas.slice(0, 4)) {
      const txt = String(a ?? "").trim();
      if (!txt) continue;
      const severity = /erro|falhou/i.test(txt) ? "high" : /rascunho|nenhum/i.test(txt) ? "medium" : "info";
      alertas.push({ module: "studio", severity, text: txt });
    }
  } else {
    frases.push("Studio indisponível para checar publicações agora.");
  }

  return {
    ok: leads.ok || ads.ok || content.ok,
    checkedAt,
    leads,
    ads,
    content,
    alertas_proativos: alertas,
    resumo_falado: frases.join(" "),
  };
}
