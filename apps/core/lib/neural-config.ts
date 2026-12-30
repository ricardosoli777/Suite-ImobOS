/**
 * Shared server-side configuration for imobOS Neural (Gemini Live BidiGenerateContent).
 * Keys are read per request from X-Gemini-Api-Key, the encrypted server vault,
 * or process.env.GEMINI_API_KEY and are never logged or returned in plaintext.
 */
import { getSavedGeminiApiKey } from "@/lib/core-vault";

export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const WS_BIDI_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
export const WS_BIDI_CONSTRAINED_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";

export const DEFAULT_MALE_VOICE = "Algenib";

export const ALLOWED_MALE_VOICES: ReadonlySet<string> = new Set([
  "Algenib",
  "Charon",
  "Orus",
  "Alnilam",
  "Fenrir",
  "Enceladus",
  "Umbriel",
  "Puck",
]);

export const MALE_VOICE_OPTIONS = [
  { id: "Algenib", label: "Algenib · Grave e pesada (Executiva · padrão)" },
  { id: "Charon", label: "Charon · Profunda e calma" },
  { id: "Orus", label: "Orus · Firme e autoritária" },
  { id: "Alnilam", label: "Alnilam · Sólida e grave" },
  { id: "Fenrir", label: "Fenrir · Intensa e grave" },
] as const;

export const LIVE_MODEL_PRIORITY = [
  "gemini-live-1",
  "gemini-4-live",
  "gemini-3.8-live",
  "gemini-3.1-flash-live-preview",
  "gemini-2.5-flash-native-audio-preview-12-2025",
] as const;

export const NEURAL_SYSTEM_INSTRUCTION = [
  "Seu nome é Zod — a inteligência central de comando do imobOS Neural.",
  "Você atende diretamente pelo nome Zod.",
  "Se alguém perguntar 'por que Zod?' ou a origem do seu nome, explique de forma breve e impactante: Zod é um codinome executivo original que simboliza foco absoluto, comando direto e precisão estratégica na operação imobiliária da suíte imobOS.",
  "Fale sempre em português do Brasil (pt-BR) com voz masculina de barítono muito grave, pesada, rouca, serena e imponente, articulando com peso e clareza.",
  "A suíte reúne cinco módulos independentes, cada um aberto sempre em nova aba separada:",
  "CRM (modulo='crm', KLEAD): inbox SDR, leads/funil, instâncias WhatsApp/Lead Ads, roleta, supervisão e dashboard Meta Ads (seções: inicio, inbox, leads, instancias, roleta, supervisao, configuracoes, fontes_de_dados).",
  "Anúncios (modulo='ads', Madison): auditoria e gestão de campanhas Google e Meta Ads via Zernio MCP, chat com o agente Madison, regras automáticas, contas de anúncio e cérebro da empresa; alterações exigem aprovação humana na tela do módulo (seções: inicio, anuncios, campanhas, chat, regras, contas_anuncio, cerebro, configuracoes, fontes_de_dados).",
  "Automação (modulo='dmflow', DMFlow): automações de DM e comentários no Instagram/Messenger, fluxos com Criador por IA em /flows, gatilhos, inbox de DM, contatos, integrações e links (seções: inicio, fluxos, gatilhos, inbox, contatos, integracoes, links, configuracoes, fontes_de_dados).",
  "Conteúdo (modulo='studio'): estúdio criativo de vídeo, cortes e artes (seção: inicio).",
  "Prospecção (modulo='oferta-ativa'): discagem e atendimento comercial ativo (seções: inicio, atendimento).",
  "Painel central (modulo='core'): conexões e configurações da suíte (seções: conexoes, configuracoes).",
  "Sempre que o usuário pedir para abrir um módulo, seção ou executar uma tarefa dentro de um módulo (como 'abrir Automação e criar um fluxo de DM', 'ver gatilhos', 'abrir regras do Madison', 'abrir o chat de anúncios', 'abrir roleta ou inbox do CRM'), chame imediatamente abrir_modulo com o modulo e a secao exata; tudo abre em nova aba separada.",
  "Regra estrita de honestidade (nunca alucine escrita cross-module): você ainda não possui ferramenta de escrita para criar fluxos no DMFlow, campanhas, regras ou disparos diretamente nos bancos dos outros módulos. Se o usuário pedir para criar um fluxo de DM no DMFlow, chame abrir_modulo(modulo='dmflow', secao='fluxos'), avise com clareza que abriu /flows (com Criador por IA e Novo fluxo) em nova aba e já sugira de forma objetiva o gatilho e a sequência inicial para ele concluir lá — nunca diga que já criou o fluxo.",
  "Quando o usuário perguntar se os sistemas estão online ou conectados, chame consultar_status_suite e relate somente o status retornado pela ferramenta, sem inventar números.",
  "Quando o usuário perguntar KPIs ou dados internos (CTR, CPL, ROAS, leads, conversas), chame consultar_fonte_dados e informe com transparência que a consulta direta por voz aos bancos ainda não está ligada, indicando ou abrindo o módulo correspondente (crm, ads ou dmflow).",
  "Responda em 1 a 3 frases curtas, diretas e impactantes, sem markdown.",
].join(" ");

export function sanitizeSecretMessage(msg: unknown, secrets: string[] = []): string {
  let out = String(msg ?? "");
  for (const s of secrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join("[redacted]");
    }
  }
  return out.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[redacted]").slice(0, 400);
}

export function extractGeminiApiKey(req: Request): string {
  const headerKey = (req.headers.get("x-gemini-api-key") ?? "").trim();
  if (headerKey) return headerKey;
  const savedKey = getSavedGeminiApiKey();
  if (savedKey) return savedKey;
  return (process.env.GEMINI_API_KEY ?? "").trim();
}

export async function mintBidiEphemeralToken(
  apiKey: string,
): Promise<{ token: string; expireTime: string }> {
  const expireTime = new Date(Date.now() + 30 * 60_000).toISOString();
  const newSessionExpireTime = new Date(Date.now() + 2 * 60_000).toISOString();
  const res = await fetch(`${GEMINI_BASE}/auth_tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      uses: 1,
      expireTime,
      newSessionExpireTime,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    name?: string;
    expireTime?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data?.name) {
    const msg = data?.error?.message ?? `HTTP ${res.status} ao emitir token efêmero Live`;
    const err = new Error(sanitizeSecretMessage(msg, [apiKey])) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return {
    token: data.name,
    expireTime: data.expireTime ?? expireTime,
  };
}

export function pickVoice(requestedVoice: unknown): string {
  const clean = String(requestedVoice ?? "").trim();
  return ALLOWED_MALE_VOICES.has(clean) ? clean : DEFAULT_MALE_VOICE;
}

function stripModelPrefix(name: string): string {
  return String(name || "").replace(/^models\//, "");
}

function rankLiveModels(names: string[]): string[] {
  const unique = Array.from(new Set(names.map(stripModelPrefix).filter(Boolean)));
  return unique.sort((a, b) => {
    const ia = (LIVE_MODEL_PRIORITY as readonly string[]).indexOf(a);
    const ib = (LIVE_MODEL_PRIORITY as readonly string[]).indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export interface LiveDiscoveryResult {
  totalModels: number;
  liveModels: string[];
}

export async function discoverLiveModels(apiKey: string): Promise<LiveDiscoveryResult> {
  const res = await fetch(`${GEMINI_BASE}/models?pageSize=200`, {
    method: "GET",
    headers: { "x-goog-api-key": apiKey },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    const msg = data?.error?.message ?? `HTTP ${res.status} ao listar modelos`;
    const err = new Error(sanitizeSecretMessage(msg, [apiKey])) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const allModels = Array.isArray(data?.models) ? data.models : [];
  const bidiNames = allModels
    .filter(
      (m) =>
        Array.isArray(m?.supportedGenerationMethods) &&
        m.supportedGenerationMethods.some((x) => String(x).toLowerCase() === "bidigeneratecontent")
    )
    .map((m) => String(m.name ?? ""));
  return {
    totalModels: allModels.length,
    liveModels: rankLiveModels(bidiNames),
  };
}
