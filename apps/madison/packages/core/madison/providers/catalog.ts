import { createHash } from 'node:crypto';
import {
  MODEL_ID_PATTERN,
  type AIModelModality,
  type ModelProvider,
  type ProviderCatalogModel,
  type ProviderCatalogResult,
} from './providers';

type Env = Record<string, string | undefined>;

const CATALOG_CACHE_TTL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_PAGES_GUARD = 50;
const DEFAULT_PAGE_SIZE = 100;

type CacheEntry = {
  expiresAt: number;
  result: ProviderCatalogResult;
};

const catalogCache = new Map<string, CacheEntry>();

export function clearMadisonCatalogCache(): void {
  catalogCache.clear();
}

function cacheKeyOf(provider: ModelProvider, key: string, scopeId = 'self-hosted'): string {
  const keySha256 = createHash('sha256').update(key).digest('hex');
  return `${scopeId}:${provider}:${keySha256}`;
}

function baseUrl(value: string | undefined, fallback: string): string {
  return (value?.trim() || fallback).replace(/\/+$/, '');
}

function buildPageUrl(provider: ModelProvider, env: Env, cursor?: string): string {
  if (provider === 'gemini') {
    const base = `${baseUrl(env.MADISON_GEMINI_URL, 'https://generativelanguage.googleapis.com')}/v1beta/models?pageSize=${DEFAULT_PAGE_SIZE}`;
    return cursor ? `${base}&pageToken=${encodeURIComponent(cursor)}` : base;
  }
  if (provider === 'claude') {
    const base = `${baseUrl(env.MADISON_ANTHROPIC_URL, 'https://api.anthropic.com')}/v1/models?limit=${DEFAULT_PAGE_SIZE}`;
    return cursor ? `${base}&after_id=${encodeURIComponent(cursor)}` : base;
  }
  const base = `${baseUrl(env.MADISON_OPENAI_URL, 'https://api.openai.com')}/v1/models`;
  return cursor ? `${base}?after=${encodeURIComponent(cursor)}` : base;
}

function requestHeaders(provider: ModelProvider, key: string): Record<string, string> {
  if (provider === 'gemini') return { 'x-goog-api-key': key };
  if (provider === 'claude') return { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
  return { authorization: `Bearer ${key}` };
}

function extractNextCursor(
  provider: ModelProvider,
  data: Record<string, unknown>,
  rawItems: Record<string, unknown>[],
): string | null {
  if (provider === 'gemini') {
    return typeof data.nextPageToken === 'string' && data.nextPageToken.trim() ? data.nextPageToken.trim() : null;
  }
  if (data.has_more === true) {
    if (typeof data.last_id === 'string' && data.last_id.trim()) return data.last_id.trim();
    const last = rawItems[rawItems.length - 1];
    if (last && typeof last.id === 'string' && last.id.trim()) return last.id.trim();
  }
  return null;
}

function extractCreatedAt(provider: ModelProvider, raw: Record<string, unknown>): string | null {
  if (provider === 'codex' && typeof raw.created === 'number' && Number.isFinite(raw.created)) {
    return new Date(raw.created * 1000).toISOString();
  }
  if (provider === 'claude' && typeof raw.created_at === 'string' && !Number.isNaN(Date.parse(raw.created_at))) {
    return raw.created_at;
  }
  // Never infer a release date from the model name.
  return null;
}

function detectNonLlmById(id: string): { modality: AIModelModality; reason: string } | null {
  const lower = id.toLowerCase();
  if (/embedding|text-embedding|embed-|babbage-002|davinci-002|^aqa$/.test(lower)) {
    return {
      modality: 'embeddings',
      reason: 'Modelo de embeddings (incompatível com chat/agente).',
    };
  }
  if (/imagen|dall-e|gpt-image|image-generation/.test(lower)) {
    return {
      modality: 'image',
      reason: 'Modelo de geração de imagem (incompatível com chat/agente).',
    };
  }
  if (/^veo\b|veo-|sora/.test(lower)) {
    return {
      modality: 'video',
      reason: 'Modelo de geração de vídeo (incompatível com chat/agente).',
    };
  }
  if (/whisper|tts|transcribe|lyria|moderation|audio-preview/.test(lower)) {
    return {
      modality: 'audio',
      reason: 'Modelo de áudio/transcrição/moderação (incompatível com chat/agente).',
    };
  }
  return null;
}

function classifyModel(provider: ModelProvider, raw: Record<string, unknown>): ProviderCatalogModel | null {
  const rawId = typeof raw.id === 'string' ? raw.id : typeof raw.name === 'string' ? raw.name : '';
  const id = rawId.replace(/^models\//, '').trim();
  if (!id || !MODEL_ID_PATTERN.test(id)) return null;

  const displayName =
    typeof raw.displayName === 'string' && raw.displayName.trim()
      ? raw.displayName.trim()
      : typeof raw.display_name === 'string' && raw.display_name.trim()
        ? raw.display_name.trim()
        : id;

  const createdAt = extractCreatedAt(provider, raw);
  let modality: AIModelModality = 'llm';
  let compatible = true;
  let incompatibilityReason: string | null = null;

  if (provider === 'gemini' && Array.isArray(raw.supportedGenerationMethods)) {
    const methods = raw.supportedGenerationMethods.map((method) => String(method));
    if (!methods.includes('generateContent')) {
      compatible = false;
      if (methods.includes('embedContent') || methods.includes('embedText')) {
        modality = 'embeddings';
        incompatibilityReason = 'Modelo de embeddings (não suporta generateContent).';
      } else {
        const byId = detectNonLlmById(id);
        modality = byId?.modality ?? 'unknown';
        incompatibilityReason = byId?.reason ?? 'Modelo não suporta generateContent.';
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
      textGeneration: compatible ? 'supported' : 'unsupported',
      // Listing via API never proves compatibility with the pinned CLI/SDK version.
      cliCompatible: compatible ? 'unknown' : 'unsupported',
    },
    costTier: 'unknown',
  };
}

function sortItems(items: ProviderCatalogModel[]): ProviderCatalogModel[] {
  return [...items].sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (Number.isFinite(diff) && diff !== 0) return diff;
    }
    return a.id.localeCompare(b.id);
  });
}

async function readBoundedJson(response: Response): Promise<Record<string, unknown>> {
  const reader = response.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PAGE_BYTES) throw new Error('response_too_large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
}

function failureResult(
  provider: ModelProvider,
  status: ProviderCatalogResult['status'],
  pagesFetched: number,
  error: string,
): ProviderCatalogResult {
  return {
    schemaVersion: '1.0.0',
    provider,
    status,
    models: [],
    items: [],
    totalCount: 0,
    compatibleCount: 0,
    pagesFetched,
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
    error,
  };
}

/**
 * Queries the provider's dynamic model catalog using GET /models pagination only (zero POST generation calls).
 * Never falls back silently to another provider or paid model, and never leaks or logs raw API keys.
 */
export async function fetchMadisonProviderCatalog(
  provider: ModelProvider,
  key: string,
  opts: {
    scopeId?: string;
    env?: Env;
    fetchImpl?: typeof fetch;
    bypassCache?: boolean;
  } = {},
): Promise<ProviderCatalogResult> {
  const trimmedKey = key.trim();
  if (!trimmedKey) {
    return failureResult(
      provider,
      'missing_key',
      0,
      'Configure uma chave de API para consultar os modelos disponíveis deste provedor.',
    );
  }

  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const cacheKey = cacheKeyOf(provider, trimmedKey, opts.scopeId);

  if (!opts.bypassCache) {
    const cached = catalogCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.result, cacheHit: true };
    }
    if (cached) catalogCache.delete(cacheKey);
  }

  const seenCursors = new Set<string>();
  const byId = new Map<string, ProviderCatalogModel>();
  let cursor: string | undefined;
  let pagesFetched = 0;

  for (;;) {
    const url = buildPageUrl(provider, env, cursor);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: requestHeaders(provider, trimmedKey),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'manual',
      });
    } catch {
      return failureResult(
        provider,
        'pagination_interrupted_partial',
        pagesFetched,
        pagesFetched >= 1
          ? `A listagem de modelos foi interrompida após ${pagesFetched} página(s); o catálogo parcial não foi aplicado.`
          : 'Não foi possível acessar o catálogo do provedor agora. Tente novamente.',
      );
    }

    if (response.status === 401 || response.status === 403 || (provider === 'gemini' && response.status === 400)) {
      await response.body?.cancel().catch(() => {});
      catalogCache.delete(cacheKey);
      return failureResult(
        provider,
        'invalid_or_revoked_key',
        pagesFetched,
        'A chave informada não tem acesso ou foi recusada pelo provedor. Nenhum outro provedor foi ativado automaticamente.',
      );
    }

    if (response.status === 429) {
      await response.body?.cancel().catch(() => {});
      return failureResult(
        provider,
        'rate_limited_or_quota_exceeded',
        pagesFetched,
        'Limite de requisições ou cota do provedor atingido (HTTP 429). Nenhum fallback pago foi ativado.',
      );
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return failureResult(
        provider,
        'pagination_interrupted_partial',
        pagesFetched,
        pagesFetched >= 1
          ? `A listagem de modelos foi interrompida na página ${pagesFetched + 1} (HTTP ${response.status}); catálogo parcial não aplicado.`
          : `O provedor não retornou o catálogo (HTTP ${response.status}).`,
      );
    }

    let data: Record<string, unknown>;
    try {
      data = await readBoundedJson(response);
    } catch {
      return failureResult(
        provider,
        'pagination_interrupted_partial',
        pagesFetched,
        pagesFetched >= 1
          ? `Resposta inválida após ${pagesFetched} página(s); o catálogo parcial não foi aplicado.`
          : 'Resposta inválida ao consultar o catálogo do provedor.',
      );
    }

    pagesFetched += 1;
    const rawList = provider === 'gemini' ? data.models : data.data;
    const rawItems = Array.isArray(rawList) ? (rawList as Record<string, unknown>[]) : [];
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const model = classifyModel(provider, rawItem);
      if (model && !byId.has(model.id)) byId.set(model.id, model);
    }

    const nextCursor = extractNextCursor(provider, data, rawItems);
    if (!nextCursor) break;

    if (seenCursors.has(nextCursor) || pagesFetched >= MAX_PAGES_GUARD) {
      return failureResult(
        provider,
        'pagination_loop_detected',
        pagesFetched,
        'Loop de paginação detectado ao listar modelos do provedor.',
      );
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  const items = sortItems(Array.from(byId.values()));
  const models = items.filter((item) => item.compatible).map((item) => item.id);
  const result: ProviderCatalogResult = {
    schemaVersion: '1.0.0',
    provider,
    status: items.length === 0 ? 'empty_catalog' : 'ok',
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
