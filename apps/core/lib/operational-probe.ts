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

export async function fetchYouTubeSummary(
  options: OperationalProbeOptions = {}
): Promise<OperationalResult> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return fetchWithBearer(`${moduleBaseUrl("studio", rootDomain)}/imobos/v1/youtube-summary`, options);
}

export type BriefingTurno = "todos" | "manha" | "tarde" | "noite";

function normalizeTurno(raw: string | undefined): BriefingTurno {
  const v = String(raw ?? "todos").trim().toLowerCase();
  if (v === "manha" || v === "manhã") return "manha";
  if (v === "tarde") return "tarde";
  if (v === "noite") return "noite";
  return "todos";
}

function turnoLabel(turno: BriefingTurno): string {
  if (turno === "manha") return "turno da manhã";
  if (turno === "tarde") return "turno da tarde";
  if (turno === "noite") return "turno da noite";
  return "dia de hoje";
}

export async function collectExecutiveBriefing(
  params: { hours?: number; datePreset?: string; sync?: boolean; turno?: string } = {},
  options: OperationalProbeOptions = {}
): Promise<{
  ok: boolean;
  checkedAt: string;
  turno: BriefingTurno;
  leads: OperationalResult;
  ads: OperationalResult;
  content: OperationalResult;
  youtube: OperationalResult;
  relatorio_turno: Record<string, unknown>;
  alertas_proativos: ProactiveAlert[];
  resumo_falado: string;
}> {
  const checkedAt = new Date().toISOString();
  const turno = normalizeTurno(params.turno);
  const [leads, ads, content] = await Promise.all([
    fetchLeadsSummary({ hours: params.hours ?? 24 }, options),
    fetchAdsSummary({ datePreset: params.datePreset ?? "last_7d" }, options),
    fetchContentSummary({ sync: params.sync !== false }, options),
  ]);

  const ytData =
    content.ok && content.data && content.data.youtube && typeof content.data.youtube === "object"
      ? (content.data.youtube as Record<string, unknown>)
      : null;
  const youtube: OperationalResult = ytData
    ? { ok: true, disponivel: true, checkedAt, data: ytData }
    : await fetchYouTubeSummary(options);

  const alertas: ProactiveAlert[] = [];
  const frases: string[] = [];
  const label = turnoLabel(turno);

  let leadsHoje = 0;
  let leadsPeriodo = 0;
  let semAtrib = 0;
  if (leads.ok && leads.data) {
    leadsHoje = Number(leads.data.novos_hoje ?? 0);
    leadsPeriodo = Number(leads.data.novos_periodo ?? 0);
    semAtrib = Number(leads.data.sem_atribuicao_periodo ?? 0);
    frases.push(
      `Recebido: ${leadsHoje} lead(s) novo(s) hoje (${leadsPeriodo} nas últimas ${Number(leads.data.hours ?? 24)}h)${
        semAtrib > 0 ? `, sendo ${semAtrib} aguardando atribuição` : ""
      }.`
    );
    if (semAtrib > 0) {
      alertas.push({
        module: "crm",
        severity: "high",
        text: `${semAtrib} lead(s) novo(s) aguardando atribuição no CRM.`,
      });
    }
  } else {
    frases.push("CRM indisponível para consultar leads agora.");
  }

  let bestAdSummary = "";
  if (ads.ok && ads.data && ads.data.configurado && ads.data.disponivel) {
    const best = ads.data.melhor_anuncio as Record<string, unknown> | null;
    const worst = ads.data.pior_anuncio_alerta as Record<string, unknown> | null;
    if (best && typeof best === "object") {
      const name = String(best.ad_name ?? "");
      if (best.sem_leads_ainda) {
        bestAdSummary = `Sem leads nos anúncios ativos; destaque de cliques: "${name}".`;
      } else {
        const cpl = best.cpl != null ? `R$ ${Number(best.cpl).toFixed(2).replace(".", ",")}` : "n/d";
        bestAdSummary = `Melhor anúncio: "${name}" (${Number(best.leads ?? 0)} lead(s), CPL ${cpl}).`;
        alertas.push({
          module: "ads",
          severity: "info",
          text: `Melhor anúncio: "${name}" com ${Number(best.leads ?? 0)} lead(s) a CPL ${cpl}.`,
        });
      }
      frases.push(bestAdSummary);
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

  let igFeito = 0;
  let igProgramado = 0;
  let igRascunhos = 0;
  let igErros = 0;
  let ytFila = 0;
  let ytProntosHoje = 0;
  let radarCriadosHoje = 0;
  let radarAtivo = false;
  let driveEnviados = 0;

  if (content.ok && content.data) {
    const hoje = (content.data.hoje as Record<string, unknown> | undefined) ?? {};
    const porTurno = (hoje.por_turno as Record<string, Record<string, unknown>> | undefined) ?? {};
    const bucket = turno === "todos" ? hoje : (porTurno[turno] ?? {});
    igFeito = Number(bucket.publicados ?? 0);
    igProgramado = Number(bucket.agendados ?? 0);
    igRascunhos = Number(bucket.rascunhos ?? 0);
    igErros = Number(bucket.erros ?? 0);

    const cron = (content.data.cron_radar as Record<string, unknown> | null) ?? null;
    radarAtivo = Boolean(cron?.ativo);
    radarCriadosHoje = Number(cron?.criadosHoje ?? 0);

    const drive = (content.data.google_drive as Record<string, unknown> | null) ?? null;
    driveEnviados = Number(drive?.totalEnviados ?? 0);

    const calHoje = (content.data.calendario_hoje as Record<string, unknown> | null) ?? null;
    const ytHoje = (calHoje?.youtube as Record<string, unknown> | undefined) ?? {};
    ytProntosHoje = Number(ytHoje.prontos ?? youtube.data?.prontos_hoje ?? 0);
    ytFila = Number(youtube.data?.total_fila ?? ytHoje.fila ?? 0);

    frases.push(
      `No ${label}: ${igFeito} publicado(s)/enviado(s) no Instagram, ${igProgramado} programado(s), ${igRascunhos} rascunho(s)${
        igErros > 0 ? ` e ${igErros} erro(s)` : ""
      }.`
    );
    frases.push(
      `Produção e nuvem: Radar ${radarAtivo ? `ativo (${radarCriadosHoje} criado(s) hoje)` : "pausado"}, YouTube Shorts com ${ytProntosHoje} enviado(s) hoje e ${ytFila} na fila, Google Drive com ${driveEnviados} backup(s).`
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

  const relatorio_turno = {
    turno,
    label,
    recebido: {
      leads_novos_hoje: leadsHoje,
      leads_ultimas_horas: leadsPeriodo,
      sem_atribuicao: semAtrib,
    },
    anuncios: {
      resumo: bestAdSummary || null,
      melhor_anuncio: ads.data?.melhor_anuncio ?? null,
      pior_anuncio_alerta: ads.data?.pior_anuncio_alerta ?? null,
    },
    programado: {
      instagram_agendados: igProgramado,
      instagram_rascunhos: igRascunhos,
      youtube_fila: ytFila,
      radar_ativo: radarAtivo,
      radar_proxima: (content.data?.cron_radar as Record<string, unknown> | null)?.proximaExecucao ?? null,
    },
    feito: {
      radar_criados_hoje: radarCriadosHoje,
      drive_backups_total: driveEnviados,
      fila_producao: content.data?.fila_producao ?? null,
    },
    enviado: {
      instagram_publicados: igFeito,
      instagram_erros: igErros,
      youtube_enviados_hoje: ytProntosHoje,
    },
  };

  return {
    ok: leads.ok || ads.ok || content.ok,
    checkedAt,
    turno,
    leads,
    ads,
    content,
    youtube,
    relatorio_turno,
    alertas_proativos: alertas,
    resumo_falado: frases.join(" "),
  };
}

export function formatBriefingForWhatsApp(briefing: {
  turno?: string;
  relatorio_turno?: Record<string, unknown>;
  youtube?: OperationalResult;
  alertas_proativos?: ProactiveAlert[];
}): string {
  const rel = (briefing.relatorio_turno ?? {}) as Record<string, Record<string, unknown>>;
  const rec = rel.recebido ?? {};
  const prog = rel.programado ?? {};
  const feito = rel.feito ?? {};
  const env = rel.enviado ?? {};
  const anu = rel.anuncios ?? {};
  const ytCanais = Array.isArray(briefing.youtube?.data?.canais)
    ? (briefing.youtube!.data!.canais as Array<Record<string, unknown>>)
    : [];
  const ytCanal = ytCanais[0];
  const lines = [
    `*imobOS · Relatório Executivo (${String(rel.label ?? briefing.turno ?? "hoje")})*`,
    "",
    `• *Leads:* ${Number(rec.leads_novos_hoje ?? 0)} hoje (${Number(rec.leads_ultimas_horas ?? 0)} nas últimas 24h)${
      Number(rec.sem_atribuicao ?? 0) > 0 ? ` · ${Number(rec.sem_atribuicao)} sem atribuição` : ""
    }`,
    anu.resumo ? `• *Meta Ads:* ${String(anu.resumo)}` : "• *Meta Ads:* sem destaque disponível",
    `• *Instagram:* ${Number(env.instagram_publicados ?? 0)} publicado(s) · ${Number(prog.instagram_agendados ?? 0)} agendado(s) · ${Number(prog.instagram_rascunhos ?? 0)} rascunho(s)`,
    `• *YouTube:* ${Number(env.youtube_enviados_hoje ?? 0)} enviado(s) hoje · ${Number(prog.youtube_fila ?? 0)} na fila${
      ytCanal ? ` · ${String(ytCanal.titulo ?? "Canal")}: ${ytCanal.inscritos ?? "—"} inscritos` : ""
    }`,
    `• *Radar & Drive:* Radar ${prog.radar_ativo ? "ativo" : "pausado"} (${Number(feito.radar_criados_hoje ?? 0)} criado(s) hoje) · Drive ${Number(feito.drive_backups_total ?? 0)} backup(s)`,
  ];
  const altos = (briefing.alertas_proativos ?? []).filter((a) => a.severity === "high").slice(0, 3);
  if (altos.length > 0) {
    lines.push("", "*Atenção prioritária:*");
    for (const a of altos) lines.push(`- ${a.text}`);
  }
  return lines.join("\n").slice(0, 2400);
}
