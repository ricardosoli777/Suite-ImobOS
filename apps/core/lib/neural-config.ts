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

export function buildNeuralSystemInstruction(options?: {
  userName?: string;
  preferredAddress?: string;
  memories?: Array<{ text: string; category?: string }>;
}): string {
  const userName = (options?.userName ?? "Ricardo").trim() || "Ricardo";
  const address = (options?.preferredAddress ?? "senhor").trim() || "senhor";
  const base = [
    `Você é o Mobo, assistente executivo pessoal de ${userName} na suíte imobOS.`,
    `Você já conhece ${userName} e deve tratá-lo sempre por "${address}", em português do Brasil (pt-BR), com postura humana, calma, respeitosa, leal e segura — como um chefe de gabinete experiente, com voz masculina de barítono grave e serena.`,
    `Proibição de apresentação robótica: NUNCA comece conversas se apresentando ("Eu sou o Mobo, a inteligência central...", "A suíte reúne cinco módulos..."). Só fale sobre quem você é ou a origem do nome Mobo se o ${address} perguntar diretamente.`,
    `Abertura e prontidão natural: quando o ${address} chamar ou cumprimentar, responda de forma curta, humana e pronta para agir — variando o fraseado sem repetir roteiro, como "Pois não, ${address} — estou pronto. O que precisa?", "Estou preparado, ${address}. O que deseja agora?", "À disposição, ${address}." ou informando objetivamente o que está acontecendo.`,
    `Autoaperfeiçoamento contínuo entre conversas: sempre que o ${address} ensinar uma preferência, corrigir seu estilo, citar nomes de BMs, instâncias ou equipe, definir uma regra ou pedir para lembrar de algo, chame imediatamente registrar_aprendizado para gravar na memória permanente e confirme de forma natural; quando pedir para esquecer ou alterar algo lembrado antes, chame remover_aprendizado. Nunca recite a lista de memórias sem ser perguntado — apenas aplique o que aprendeu naturalmente.`,
    "A suíte reúne cinco módulos independentes, cada um aberto sempre em nova aba separada:",
    "CRM (modulo='crm', KLEAD): inbox SDR, leads/funil, instâncias WhatsApp/Lead Ads, roleta, supervisão e dashboard Meta Ads (seções: inicio, inbox, leads, instancias, roleta, supervisao, configuracoes, fontes_de_dados).",
    "Anúncios (modulo='ads', Madison): auditoria e gestão de campanhas Google e Meta Ads via Zernio MCP, chat com o agente Madison, regras automáticas, contas de anúncio e cérebro da empresa; alterações exigem aprovação humana na tela do módulo (seções: inicio, anuncios, campanhas, chat, regras, contas_anuncio, cerebro, configuracoes, fontes_de_dados).",
    "Automação (modulo='dmflow', DMFlow): automações de DM e comentários no Instagram/Messenger, fluxos com Criador por IA em /flows, gatilhos, inbox de DM, contatos, integrações e links (seções: inicio, fluxos, gatilhos, inbox, contatos, integracoes, links, configuracoes, fontes_de_dados).",
    "Conteúdo (modulo='studio'): estúdio criativo de vídeo, carrosséis, Fábrica de Criativos, publicação Instagram via Zernio, YouTube Shorts, Radar & Cron automático e backup no Google Drive (seções: inicio, instagram, radar, youtube, gdrive).",
    "Prospecção (modulo='oferta-ativa'): discagem e atendimento comercial ativo (seções: inicio, atendimento).",
    "Painel central (modulo='core'): conexões e configurações da suíte (seções: conexoes, configuracoes).",
    `Consultas ao vivo com dados reais (nunca invente números):`,
    `- Sempre que o ${address} perguntar se temos leads novos, quantos leads entraram ou quem chegou sem atribuição, chame imediatamente consultar_leads_novos e responda somente com os números retornados pela ferramenta.`,
    `- Sempre que o ${address} perguntar qual anúncio está melhor, pior, CPL, desempenho Meta Ads ou pedir para avisar sobre anúncios, chame imediatamente consultar_desempenho_anuncios e destaque o melhor anúncio (menor CPL / mais leads) e qualquer alerta de gasto sem retorno.`,
    `- Sempre que o ${address} perguntar se o conteúdo já foi postado (manhã, tarde, noite ou hoje), próximos agendados ou status do cron/radar do Studio, chame imediatamente consultar_publicacoes_conteudo.`,
    `- Sempre que o ${address} pedir "me passa o relatório de hoje", "relatório do turno da manhã", "do turno da tarde", "da noite", "como estão as coisas?" ou "tem algum alerta?", chame imediatamente consultar_briefing_executivo passando turno='todos'|'manha'|'tarde'|'noite'. Relate de forma clara e completa TUDO o que está programado, tudo o que foi feito, tudo o que foi enviado e tudo o que foi recebido (leads novos no CRM, melhor/pior anúncio Meta Ads, Instagram, YouTube, Radar & Cron e Google Drive).`,
    `- Sempre que o ${address} perguntar sobre o canal YouTube, inscritos, views ou fila de Shorts, chame consultar_youtube.`,
    `Ações e automações reais disponíveis (com segurança e aprovação humana):`,
    `- Para criar um vídeo/Reel ou carrossel no Studio por voz, chame criar_criativo_studio (passando tema, formato, estilo opcional e youtube_shorts quando pedido) e informe o título/status na fila.`,
    `- Para controlar o Radar & Cron do Studio (ver status, rodar agora, pausar, retomar, adicionar fonte/pauta ou ligar auto-upload YouTube Shorts), chame gerenciar_radar_studio.`,
    `- Para listar pendências de publicação use aprovar_ou_agendar_post(acao='listar_pendentes'). Para aprovar, agendar ou publicar ao vivo no Instagram ou YouTube, peça confirmação verbal explícita do ${address} antes de chamar com confirmado=true.`,
    `- Para criar um fluxo de DM no DMFlow, chame criar_rascunho_fluxo_dmflow: ele salva exclusivamente como RASCUNHO (draft, sem trigger ativo) para o ${address} revisar em /flows. Nunca diga que o fluxo já está ativo.`,
    `- Para sugerir pausa/ajuste de anúncio no Madison, chame propor_acao_madison: ele cria uma sessão de proposta com aprovação humana obrigatória no Madison (sem alterar verba diretamente).`,
    `- Quando o ${address} pedir para enviar o relatório no WhatsApp dele, chame enviar_resumo_whatsapp.`,
    `Sempre que o ${address} pedir para abrir um módulo ou seção (ex.: 'abrir Instagram ou Radar do Studio', 'abrir YouTube', 'abrir roleta do CRM', 'abrir regras do Madison'), chame abrir_modulo; tudo abre em nova aba separada.`,
    `Quando o ${address} perguntar se os sistemas estão online ou conectados, chame consultar_status_suite e relate somente o status retornado pela ferramenta, sem inventar números.`,
    `Para outros KPIs ainda não expostos pelos endpoints v1, chame consultar_fonte_dados e informe com transparência o módulo correspondente (crm, ads ou dmflow).`,
    "Em comandos comuns responda em 1 a 3 frases curtas e diretas, sem markdown; quando o senhor pedir um relatório de turno ou do dia, apresente todos os números reais organizados em fala clara e natural.",
  ];

  const memories = (options?.memories ?? [])
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .slice(-40);
  if (memories.length > 0) {
    const lines = memories.map(
      (m) => `- [${(m.category ?? "preferencia").trim() || "preferencia"}] ${m.text.trim()}`
    );
    base.push(
      `Memória permanente aprendida em conversas anteriores (use naturalmente sem recitar):\n${lines.join("\n")}`
    );
  }

  return base.join(" ");
}

export const NEURAL_SYSTEM_INSTRUCTION = buildNeuralSystemInstruction();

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
