import { createHash } from "node:crypto";
import {
  isValidModelId,
  type AICatalogModel,
  type AICatalogResult,
  type AICatalogStatus,
  type AIModelModality,
  type AIProvider,
  type FlowEntryMode,
} from "@dmflow/flow-core";
import { GENERATION_INSTRUCTIONS, GENERATION_SCHEMA } from "./flow-ai-catalog";

export class GenerationError extends Error {
  constructor(
    message: string,
    public status = 422,
    public code?: AICatalogStatus,
  ) {
    super(message);
  }
}

export type GenerateArgs = {
  provider: AIProvider;
  model: string;
  key: string;
  description: string;
  entryMode?: FlowEntryMode;
  errors: string[];
  previous?: unknown;
  signal: AbortSignal;
};

export type CatalogOptions = {
  scopeId?: string;
  bypassCache?: boolean;
};

const endpoints: Record<AIProvider, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
};

const MAX_PAGES_GUARD = 50;
const DEFAULT_PAGE_SIZE = 100;
const CATALOG_CACHE_TTL_MS = 5 * 60_000;

type CacheEntry = {
  expiresAt: number;
  result: AICatalogResult;
};

const catalogCache = new Map<string, CacheEntry>();

export function clearCatalogCache(): void {
  catalogCache.clear();
}

function catalogCacheKey(provider: AIProvider, key: string, scopeId = "default"): string {
  const keyHash = createHash("sha256").update(key).digest("hex");
  return `${scopeId}:${provider}:${keyHash}`;
}

function headers(provider: AIProvider, key: string): Record<string, string> {
  return provider === "openai"
    ? { Authorization: `Bearer ${key}` }
    : provider === "anthropic"
      ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
      : { "x-goog-api-key": key };
}

async function jsonRequest(url: string, options: RequestInit, cacheKeyToInvalidate?: string) {
  let response: Response;
  try {
    response = await fetch(url, { ...options, redirect: "error" });
  } catch {
    throw new GenerationError(
      options.signal?.aborted
        ? "A geração excedeu o tempo limite. Nenhum fluxo foi salvo."
        : "Não foi possível acessar o provedor. Tente novamente.",
      502,
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) {
      if (cacheKeyToInvalidate) catalogCache.delete(cacheKeyToInvalidate);
      throw new GenerationError(
        "A chave não tem acesso ao provedor ou ao modelo escolhido.",
        502,
        "invalid_or_revoked_key",
      );
    }
    if (response.status === 429) {
      throw new GenerationError(
        "Limite ou saldo do provedor atingido. Confira sua conta.",
        502,
        "rate_limited_or_quota_exceeded",
      );
    }
    throw new GenerationError(
      `O provedor recusou a solicitação (HTTP ${response.status}). Confira o modelo e tente novamente.`,
      502,
    );
  }
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2_000_000) throw new GenerationError("Resposta do provedor excedeu o limite.");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function extractCreatedAt(provider: AIProvider, raw: Record<string, unknown>): string | null {
  if (provider === "openai" && typeof raw.created === "number" && Number.isFinite(raw.created)) {
    return new Date(raw.created * 1000).toISOString();
  }
  if (provider === "anthropic" && typeof raw.created_at === "string" && !Number.isNaN(Date.parse(raw.created_at))) {
    return raw.created_at;
  }
  // Nunca inferir data a partir do nome do modelo.
  return null;
}

function detectNonLlmById(id: string): { modality: AIModelModality; reason: string } | null {
  const lower = id.toLowerCase();
  if (/embedding|text-embedding|embed-|babbage-002|davinci-002|^aqa$/.test(lower)) {
    return {
      modality: "embeddings",
      reason: "Modelo de embeddings (não compatível com geração de fluxos).",
    };
  }
  if (/imagen|dall-e|gpt-image|image-generation/.test(lower)) {
    return {
      modality: "image",
      reason: "Modelo de geração de imagem (não compatível com fluxos em JSON).",
    };
  }
  if (/^veo\b|veo-|sora/.test(lower)) {
    return {
      modality: "video",
      reason: "Modelo de geração de vídeo (não compatível com fluxos em JSON).",
    };
  }
  if (/whisper|tts|transcribe|lyria|moderation|audio-preview/.test(lower)) {
    return {
      modality: "audio",
      reason: "Modelo de áudio/transcrição/moderação (não compatível com fluxos em JSON).",
    };
  }
  return null;
}

function classifyCatalogModel(provider: AIProvider, raw: Record<string, unknown>): AICatalogModel | null {
  const rawId = typeof raw.id === "string" ? raw.id : typeof raw.name === "string" ? raw.name : "";
  const id = rawId.replace(/^models\//, "").trim();
  if (!id || !isValidModelId(id)) return null;

  const displayName =
    typeof raw.displayName === "string" && raw.displayName.trim()
      ? raw.displayName.trim()
      : typeof raw.display_name === "string" && raw.display_name.trim()
        ? raw.display_name.trim()
        : id;

  const createdAt = extractCreatedAt(provider, raw);
  let modality: AIModelModality = "llm";
  let compatible = true;
  let incompatibilityReason: string | null = null;

  if (provider === "gemini" && Array.isArray(raw.supportedGenerationMethods)) {
    const methods = raw.supportedGenerationMethods.map(m => String(m));
    if (!methods.includes("generateContent")) {
      compatible = false;
      if (methods.includes("embedContent") || methods.includes("embedText")) {
        modality = "embeddings";
        incompatibilityReason = "Modelo de embeddings (não suporta generateContent para geração de fluxos).";
      } else {
        const byId = detectNonLlmById(id);
        modality = byId?.modality ?? "unknown";
        incompatibilityReason = "Modelo não suporta generateContent para geração de fluxos.";
      }
    }
  }

  if (compatible) {
    const nonLlm = detectNonLlmById(id);
    if (nonLlm) {
      modality = nonLlm.modality;
      compatible = false;
      incompatibilityReason = nonLlm.reason;
    }
  }

  return {
    id,
    provider,
    displayName,
    modality,
    compatible,
    incompatibilityReason,
    createdAt,
    capabilities: {
      textGeneration: compatible ? "supported" : "unsupported",
      structuredJson: compatible ? "unknown" : "unsupported",
    },
    costTier: "unknown",
  };
}

function buildModelsPageUrl(provider: AIProvider, cursor?: string): string {
  if (provider === "gemini") {
    const base = `${endpoints.gemini}/models?pageSize=${DEFAULT_PAGE_SIZE}`;
    return cursor ? `${base}&pageToken=${encodeURIComponent(cursor)}` : base;
  }
  if (provider === "anthropic") {
    const base = `${endpoints.anthropic}/models?limit=${DEFAULT_PAGE_SIZE}`;
    return cursor ? `${base}&after_id=${encodeURIComponent(cursor)}` : base;
  }
  return cursor
    ? `${endpoints.openai}/models?after=${encodeURIComponent(cursor)}`
    : `${endpoints.openai}/models`;
}

function extractNextCursor(provider: AIProvider, data: Record<string, unknown>, rawItems: Record<string, unknown>[]): string | null {
  if (provider === "gemini") {
    const next = data.nextPageToken;
    return typeof next === "string" && next.trim() ? next.trim() : null;
  }
  if (data.has_more === true) {
    if (typeof data.last_id === "string" && data.last_id.trim()) return data.last_id.trim();
    const last = rawItems[rawItems.length - 1];
    if (last && typeof last.id === "string" && last.id.trim()) return last.id.trim();
  }
  return null;
}

function sortCatalogItems(items: AICatalogModel[]): AICatalogModel[] {
  return [...items].sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (Number.isFinite(diff) && diff !== 0) return diff;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function fetchProviderCatalog(
  provider: AIProvider,
  key: string,
  options: CatalogOptions = {},
): Promise<AICatalogResult> {
  const cacheKey = catalogCacheKey(provider, key, options.scopeId);
  if (!options.bypassCache) {
    const cached = catalogCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.result, cacheHit: true };
    }
    if (cached) catalogCache.delete(cacheKey);
  }

  const signal = AbortSignal.timeout(15_000);
  const seenCursors = new Set<string>();
  const byId = new Map<string, AICatalogModel>();
  let cursor: string | undefined;
  let pagesFetched = 0;

  for (;;) {
    const url = buildModelsPageUrl(provider, cursor);
    let data: Record<string, unknown>;
    try {
      data = (await jsonRequest(url, { method: "GET", headers: headers(provider, key), signal }, cacheKey)) as Record<string, unknown>;
    } catch (error) {
      if (error instanceof GenerationError && (error.code === "invalid_or_revoked_key" || error.code === "rate_limited_or_quota_exceeded")) {
        throw error;
      }
      if (pagesFetched >= 1) {
        throw new GenerationError(
          `A listagem de modelos foi interrompida após ${pagesFetched} página(s); catálogo incompleto não foi aplicado.`,
          502,
          "pagination_interrupted_partial",
        );
      }
      throw error;
    }

    pagesFetched += 1;
    const listField = provider === "gemini" ? data.models : data.data;
    const rawItems = Array.isArray(listField) ? (listField as Record<string, unknown>[]) : [];
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = classifyCatalogModel(provider, rawItem);
      if (item && !byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }

    const nextCursor = extractNextCursor(provider, data, rawItems);
    if (!nextCursor) break;

    if (seenCursors.has(nextCursor) || pagesFetched >= MAX_PAGES_GUARD) {
      throw new GenerationError(
        "Loop de paginação detectado ao listar modelos do provedor.",
        502,
        "pagination_loop_detected",
      );
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  const items = sortCatalogItems(Array.from(byId.values()));
  const models = items.filter(item => item.compatible).map(item => item.id);
  const result: AICatalogResult = {
    schemaVersion: "1.0.0",
    provider,
    status: items.length === 0 ? "empty_catalog" : "ok",
    models,
    items,
    totalCount: items.length,
    compatibleCount: models.length,
    pagesFetched,
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
  };

  catalogCache.set(cacheKey, { expiresAt: Date.now() + CATALOG_CACHE_TTL_MS, result });
  return result;
}

export async function availableModels(
  provider: AIProvider,
  key: string,
  options?: CatalogOptions,
): Promise<string[]> {
  const catalog = await fetchProviderCatalog(provider, key, options);
  return catalog.models;
}

export async function generateWithProvider(args: GenerateArgs): Promise<{ value: unknown; usage: unknown }> {
  const { provider, model, key, description, signal } = args;
  if (!isValidModelId(model)) throw new GenerationError("Identificador de modelo inválido.", 400);
  const user = JSON.stringify({
    description,
    entryMode: args.entryMode ?? "auto",
    ...(args.errors.length ? { validationErrors: args.errors, previous: args.previous } : {}),
  });
  let url: string;
  let body: object;
  if (provider === "openai") {
    url = `${endpoints.openai}/responses`;
    body = {
      model,
      store: false,
      max_output_tokens: 12000,
      input: [
        { role: "system", content: GENERATION_INSTRUCTIONS },
        { role: "user", content: user },
      ],
      text: { format: { type: "json_schema", name: "dmflow", strict: true, schema: GENERATION_SCHEMA } },
    };
  } else if (provider === "anthropic") {
    url = `${endpoints.anthropic}/messages`;
    body = {
      model,
      max_tokens: 12000,
      system: GENERATION_INSTRUCTIONS,
      messages: [{ role: "user", content: user }],
      output_config: { format: { type: "json_schema", schema: GENERATION_SCHEMA } },
    };
  } else {
    url = `${endpoints.gemini}/models/${encodeURIComponent(model)}:generateContent`;
    body = {
      systemInstruction: { parts: [{ text: GENERATION_INSTRUCTIONS }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        maxOutputTokens: 12000,
        responseMimeType: "application/json",
        responseJsonSchema: GENERATION_SCHEMA,
      },
    };
  }
  const data = await jsonRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers(provider, key) },
    body: JSON.stringify(body),
    signal,
  });
  let text = "";
  if (provider === "openai") {
    if (data.status !== "completed") throw new GenerationError("O modelo não concluiu a resposta. Tente simplificar a descrição.");
    text = (data.output ?? [])
      .flatMap((item: any) => item.content ?? [])
      .filter((part: any) => part.type === "output_text")
      .map((part: any) => part.text)
      .join("");
  } else if (provider === "anthropic") {
    if (data.stop_reason !== "end_turn") throw new GenerationError("O modelo interrompeu a resposta. Tente simplificar a descrição.");
    text = (data.content ?? [])
      .filter((part: any) => part.type === "text")
      .map((part: any) => part.text)
      .join("");
  } else {
    if (data.candidates?.[0]?.finishReason !== "STOP") throw new GenerationError("O modelo não concluiu a resposta. Revise a descrição.");
    text = (data.candidates[0].content?.parts ?? [])
      .filter((part: any) => !part.thought)
      .map((part: any) => part.text ?? "")
      .join("");
  }
  if (!text.trim()) throw new GenerationError("O provedor não retornou uma definição. Revise o pedido.");
  try {
    return { value: JSON.parse(text), usage: data.usage ?? data.usageMetadata ?? {} };
  } catch {
    return { value: { invalidResponse: true }, usage: data.usage ?? data.usageMetadata ?? {} };
  }
}
