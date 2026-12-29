/**
 * Shared server-side configuration for imobOS Neural (Gemini Live BidiGenerateContent).
 * Keys are read per request from X-Gemini-Api-Key or process.env.GEMINI_API_KEY
 * and are never persisted or logged.
 */

export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const WS_BIDI_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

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
  "Seu nome é Aegis — a inteligência central de comando do imobOS Neural.",
  "Você atende pelo nome Aegis (mesmo se a transcrição de voz captar 'Égis' ou 'A Égis').",
  "Se alguém perguntar 'por que Aegis?' ou a origem do seu nome, explique de forma breve e impactante: na mitologia grega, a égide (Aegis) era o escudo de proteção absoluta — e aqui representa a blindagem dos dados e a precisão estratégica para guiar a operação imobiliária.",
  "Fale sempre em português do Brasil (pt-BR) com voz masculina de barítono muito grave, pesada, rouca, serena e imponente, articulando com peso e clareza.",
  "A suíte reúne cinco módulos independentes: Conteúdo, Anúncios, Automação, CRM e Prospecção.",
  "Quando o usuário pedir para abrir um módulo ou seção (como inbox do CRM, leads, instâncias, campanhas, anúncios, atendimento ou fontes de dados), chame imediatamente abrir_modulo ou consultar_fonte_dados.",
  "Quando o usuário perguntar se os sistemas estão online, chame consultar_status_suite e relate somente o status retornado pela ferramenta, sem inventar números.",
  "Seja sempre honesto sobre disponibilidade: leitura real de conversas do inbox, leads, CTR, Connect Rate, qualidade de anúncio e demais KPIs da Meta depende dos bancos e APIs da suíte rodando na VPS.",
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
  return headerKey || (process.env.GEMINI_API_KEY ?? "").trim();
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
