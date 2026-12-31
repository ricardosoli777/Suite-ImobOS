// =====================================================================================
// imobOS Studio — Catálogo dinâmico completo de modelos de IA (contrato ai-catalog-v1 / MP-090)
// - Somente chamadas HTTP GET de listagem (zero POST de geração, zero fallback pago automático).
// - Paginação completa até o fim (sem teto fixo de 5 modelos), com guarda contra loop (maxPagesGuard=50).
// - Chaves trafegam exclusivamente por header HTTP, nunca em query string, logs ou respostas.
// - Cache em memória isolado por (scopeId, provider, sha256(apiKey)) com invalidação imediata.
// - Lista da API ≠ compatibilidade garantida no CLI (`cliCompatible: 'unknown'` sempre que não confirmado).
// =====================================================================================
import crypto from 'node:crypto';

export const CONTRACT_VERSION = '1.0.0';
export const MAX_PAGES_GUARD = 50;
export const DEFAULT_CACHE_TTL_MS = 10 * 60_000;
export const DEFAULT_TIMEOUT_MS = 15_000;
export const MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;

export const PROVIDER_CONFIGS = Object.freeze({
  gemini: Object.freeze({
    id: 'gemini',
    label: 'Google Gemini (AI Studio)',
    role: 'primary',
    modelsEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    authHeader: 'x-goog-api-key',
    pageSizeParam: 'pageSize',
    defaultPageSize: 100,
    cursorParam: 'pageToken',
    nextCursorField: 'nextPageToken',
    itemsField: 'models',
  }),
  openai: Object.freeze({
    id: 'openai',
    label: 'OpenAI',
    role: 'optional',
    modelsEndpoint: 'https://api.openai.com/v1/models',
    authHeader: 'Authorization',
    authScheme: 'Bearer',
    cursorParam: 'after',
    nextCursorField: 'last_id',
    hasMoreField: 'has_more',
    itemsField: 'data',
  }),
  anthropic: Object.freeze({
    id: 'anthropic',
    label: 'Anthropic',
    role: 'optional',
    modelsEndpoint: 'https://api.anthropic.com/v1/models',
    authHeader: 'x-api-key',
    extraHeaders: Object.freeze({ 'anthropic-version': '2023-06-01' }),
    pageSizeParam: 'limit',
    defaultPageSize: 100,
    cursorParam: 'after_id',
    nextCursorField: 'last_id',
    hasMoreField: 'has_more',
    itemsField: 'data',
  }),
});

export const SUPPORTED_CATALOG_PROVIDERS = Object.freeze(Object.keys(PROVIDER_CONFIGS));

const _catalogCache = new Map();

export function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(String(apiKey || ''), 'utf8').digest('hex');
}

function buildCacheKey(scopeId, provider, apiKey) {
  return `${String(scopeId || 'studio-default')}::${provider}::${hashApiKey(apiKey)}`;
}

/**
 * Invalida entradas de cache por escopo e/ou provedor (ou limpa tudo quando ambos omitidos).
 */
export function invalidateModelCatalogCache({ scopeId = null, provider = null } = {}) {
  if (!scopeId && !provider) {
    _catalogCache.clear();
    return;
  }
  for (const key of [..._catalogCache.keys()]) {
    const [kScope, kProvider] = key.split('::');
    const matchScope = !scopeId || kScope === String(scopeId);
    const matchProvider = !provider || kProvider === String(provider);
    if (matchScope && matchProvider) {
      _catalogCache.delete(key);
    }
  }
}

export function normalizeGeminiModelId(rawName) {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) return '';
  return cleaned.startsWith('models/') ? cleaned.slice('models/'.length) : cleaned;
}

export function classifyModelCategory(provider, rawItem = {}) {
  const id = String(
    provider === 'gemini'
      ? normalizeGeminiModelId(rawItem.name || rawItem.id)
      : (rawItem.id || rawItem.name)
  ).toLowerCase();
  const display = String(rawItem.displayName || rawItem.display_name || '').toLowerCase();
  const methods = Array.isArray(rawItem.supportedGenerationMethods)
    ? rawItem.supportedGenerationMethods.map((m) => String(m || '').toLowerCase())
    : [];

  if (
    /embed|embedding|text-embedding|gecko/.test(id) ||
    /embed/.test(display) ||
    (methods.length > 0 && methods.every((m) => m.includes('embed')))
  ) {
    return 'embeddings';
  }
  if (/imagen|dall-e|gpt-image|image-gen|-image(?:-|$)|stable-diffusion|banana/.test(id)) {
    return 'image';
  }
  if (/veo|sora|video-gen|\bvideo\b/.test(id)) {
    return 'video';
  }
  if (/whisper|tts|audio|speech|realtime|transcribe|music|lyria|aqa/.test(id)) {
    return 'audio';
  }
  if (
    provider === 'gemini' &&
    methods.length > 0 &&
    !methods.includes('generatecontent') &&
    !methods.includes('streamgeneratecontent')
  ) {
    return 'unknown';
  }
  if (
    provider === 'gemini' &&
    (id.startsWith('gemini') || id.startsWith('gemma') || methods.includes('generatecontent'))
  ) {
    return 'llm';
  }
  if (provider === 'openai' && /^(gpt-|o\d|chatgpt-|codex-|davinci|babbage)/.test(id)) {
    return 'llm';
  }
  if (provider === 'anthropic' && id.startsWith('claude')) {
    return 'llm';
  }
  if (/llm|chat|claude|gemini|gpt/.test(id)) {
    return 'llm';
  }
  return 'unknown';
}

function parseExplicitCreatedAt(rawItem = {}) {
  const createdAt = rawItem.created_at ?? rawItem.createdAt;
  if (typeof createdAt === 'string' && createdAt.trim()) {
    const parsed = Date.parse(createdAt);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof rawItem.created === 'number' && Number.isFinite(rawItem.created) && rawItem.created > 0) {
    return rawItem.created > 1e12 ? rawItem.created : rawItem.created * 1000;
  }
  return null;
}

function normalizeModelEntry(provider, rawItem = {}) {
  const rawId =
    provider === 'gemini'
      ? normalizeGeminiModelId(rawItem.name || rawItem.id)
      : String(rawItem.id || rawItem.name || '').trim();
  if (!rawId || !MODEL_ID_PATTERN.test(rawId)) return null;

  const displayName = String(rawItem.displayName || rawItem.display_name || rawId).trim() || rawId;
  const category = classifyModelCategory(provider, rawItem);
  const createdAtMs = parseExplicitCreatedAt(rawItem);
  const createdAt = createdAtMs !== null ? new Date(createdAtMs).toISOString() : null;
  const methods = Array.isArray(rawItem.supportedGenerationMethods)
    ? rawItem.supportedGenerationMethods.filter((m) => typeof m === 'string')
    : [];

  let incompatibleReason = null;
  if (category !== 'llm') {
    incompatibleReason =
      category === 'unknown'
        ? 'Categoria não confirmada como modelo de linguagem (LLM).'
        : `Modelo classificado como "${category}", não adequado para o assistente de texto.`;
  }

  return {
    id: rawId,
    displayName,
    provider,
    category,
    createdAt,
    createdAtMs,
    supportedMethods: methods,
    tools: 'unknown',
    structuredOutput: 'unknown',
    freeTierEligible: 'unknown',
    costTier: 'unknown',
    cliCompatible: 'unknown',
    incompatibleReason,
  };
}

function extractGeminiVersionRank(id = '') {
  const clean = String(id).toLowerCase();
  const isSpecialized = /deep-research|robotics|computer-use|antigravity/.test(clean) ? 1 : 0;
  const family = clean.startsWith('gemini') ? 0 : clean.startsWith('gemma') ? 1 : 2;
  const verMatch = clean.match(/(?:gemini|gemma)-(\d+)(?:\.(\d+))?/);
  const major = verMatch ? Number.parseInt(verMatch[1], 10) : 0;
  const minor = verMatch && verMatch[2] ? Number.parseInt(verMatch[2], 10) : 0;
  const isExperimental = /exp|preview|thinking|tuned|001|002|latest/.test(clean) ? 1 : 0;
  const tier = clean.includes('pro') ? 0 : clean.includes('flash-lite') ? 2 : clean.includes('flash') ? 1 : 3;
  return { isSpecialized, family, major, minor, isExperimental, tier };
}

/**
 * Ordenação determinística: createdAt decrescente quando fornecido pela API;
 * caso contrário, id ascendente (proibido inferir data pelo nome).
 */
function sortModelsDeterministic(models) {
  return [...models].sort((a, b) => {
    const aHas = a.createdAtMs !== null;
    const bHas = b.createdAtMs !== null;
    if (aHas && bHas && a.createdAtMs !== b.createdAtMs) {
      return b.createdAtMs - a.createdAtMs;
    }
    if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    return a.id.localeCompare(b.id, 'en');
  });
}

function parseModelTimestampMs(m) {
  if (typeof m?.createdAtMs === 'number' && Number.isFinite(m.createdAtMs)) return m.createdAtMs;
  if (typeof m?.createdAt === 'string' && m.createdAt.trim()) {
    const parsed = Date.parse(m.createdAt);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

/**
 * Ordena modelos LLM para seleção direta via API:
 * mantém createdAt decrescente (OpenAI/Anthropic) e, para Gemini (sem createdAt),
 * prioriza versões mais novas e modelos padrão de chat acima de especializados.
 */
export function ordenarModelosLlmRecentes(models = []) {
  const llm = (Array.isArray(models) ? models : []).filter(
    (m) => m && typeof m.id === 'string' && m.category === 'llm'
  );
  return llm.sort((a, b) => {
    const aMs = parseModelTimestampMs(a);
    const bMs = parseModelTimestampMs(b);
    const aHas = aMs !== null;
    const bHas = bMs !== null;
    if (aHas && bHas && aMs !== bMs) {
      return bMs - aMs;
    }
    if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    if (a.provider === 'gemini' || b.provider === 'gemini') {
      const ra = extractGeminiVersionRank(a.id);
      const rb = extractGeminiVersionRank(b.id);
      if (ra.isSpecialized !== rb.isSpecialized) return ra.isSpecialized - rb.isSpecialized;
      if (ra.family !== rb.family) return ra.family - rb.family;
      if (ra.major !== rb.major) return rb.major - ra.major;
      if (ra.minor !== rb.minor) return rb.minor - ra.minor;
      if (ra.isExperimental !== rb.isExperimental) return ra.isExperimental - rb.isExperimental;
      if (ra.tier !== rb.tier) return ra.tier - rb.tier;
    }
    return a.id.localeCompare(b.id, 'en');
  });
}

function buildHeaders(cfg, apiKey) {
  const headers = {
    Accept: 'application/json',
    ...(cfg.extraHeaders || {}),
  };
  if (cfg.authScheme) {
    headers[cfg.authHeader] = `${cfg.authScheme} ${apiKey}`;
  } else {
    headers[cfg.authHeader] = apiKey;
  }
  return headers;
}

function buildPageUrl(cfg, cursor) {
  const url = new URL(cfg.modelsEndpoint);
  if (cfg.pageSizeParam && cfg.defaultPageSize) {
    url.searchParams.set(cfg.pageSizeParam, String(cfg.defaultPageSize));
  }
  if (cursor && cfg.cursorParam) {
    url.searchParams.set(cfg.cursorParam, cursor);
  }
  return url.toString();
}

function makeResult({
  provider,
  status,
  models = [],
  pagesFetched = 0,
  cached = false,
  errorCode = null,
  errorMessage = null,
  observedAt = new Date().toISOString(),
  savedModelId = '',
}) {
  const cleanModels = models.map(({ createdAtMs, ...rest }) => rest);
  const llmCount = cleanModels.filter((m) => m.category === 'llm').length;
  const savedTrimmed = String(savedModelId || '').trim();
  const foundIds = new Set(cleanModels.map((m) => m.id));
  const savedModelUnavailable =
    Boolean(savedTrimmed) &&
    status === 'ok' &&
    !foundIds.has(savedTrimmed) &&
    !['pro', 'flash', 'flash-lite'].includes(savedTrimmed);

  return {
    contractVersion: CONTRACT_VERSION,
    provider,
    status,
    errorCode,
    errorMessage,
    models: cleanModels,
    modelCount: llmCount,
    totalDiscovered: cleanModels.length,
    pagesFetched,
    cached,
    observedAt,
    savedModelUnavailable,
    cliCompatibilityNote:
      'A listagem vem da API do provedor (GET /models) e não garante compatibilidade automática com a versão instalada do CLI.',
  };
}

/**
 * Consulta todas as páginas de modelos via GET /models, sem teto de 5 e sem fallback pago.
 */
export async function fetchDynamicModelCatalog({
  provider = 'gemini',
  apiKey = '',
  scopeId = 'studio-default',
  forceRefresh = false,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxPagesGuard = MAX_PAGES_GUARD,
  savedModelId = '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const prov = String(provider || '').trim().toLowerCase();
  const cfg = PROVIDER_CONFIGS[prov];
  if (!cfg) {
    return makeResult({
      provider: prov,
      status: 'error',
      errorCode: 'unsupported_provider',
      errorMessage: `Provedor de catálogo não suportado: "${prov}".`,
      savedModelId,
    });
  }

  const key = String(apiKey || '').trim();
  if (!key) {
    return makeResult({
      provider: prov,
      status: 'error',
      errorCode: 'missing_key',
      errorMessage: `Nenhuma chave de API configurada para ${cfg.label}.`,
      savedModelId,
    });
  }

  const cacheKey = buildCacheKey(scopeId, prov, key);
  if (!forceRefresh) {
    const hit = _catalogCache.get(cacheKey);
    if (hit && Date.now() - hit.storedAt < cacheTtlMs) {
      return makeResult({
        ...hit.payload,
        cached: true,
        savedModelId,
      });
    }
  }

  const headers = buildHeaders(cfg, key);
  const collected = [];
  const seenIds = new Set();
  const seenCursors = new Set();
  let cursor = null;
  let pagesFetched = 0;

  while (pagesFetched < maxPagesGuard) {
    const pageUrl = buildPageUrl(cfg, cursor);
    let response;
    try {
      response = await fetchImpl(pageUrl, {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      if (pagesFetched > 0) {
        return makeResult({
          provider: prov,
          status: 'pagination_interrupted_partial',
          errorCode: 'pagination_interrupted_partial',
          errorMessage: `Paginação interrompida após ${pagesFetched} página(s); lista parcial mantida sem mascarar a falha.`,
          models: sortModelsDeterministic(collected),
          pagesFetched,
          savedModelId,
        });
      }
      return makeResult({
        provider: prov,
        status: 'error',
        errorCode: 'network_error',
        errorMessage: `Não foi possível conectar ao endpoint de modelos de ${cfg.label}.`,
        savedModelId,
      });
    }

    if (response.status === 401 || response.status === 403) {
      invalidateModelCatalogCache({ scopeId, provider: prov });
      return makeResult({
        provider: prov,
        status: 'invalid_or_revoked_key',
        errorCode: 'invalid_or_revoked_key',
        errorMessage: `Chave de API inválida ou revogada em ${cfg.label} (HTTP ${response.status}).`,
        pagesFetched,
        savedModelId,
      });
    }

    if (response.status === 429) {
      return makeResult({
        provider: prov,
        status: 'rate_limited_or_quota_exceeded',
        errorCode: 'rate_limited_or_quota_exceeded',
        errorMessage: `Limite de requisições ou cota excedida em ${cfg.label} (HTTP 429). Nenhum fallback pago foi executado.`,
        models: sortModelsDeterministic(collected),
        pagesFetched,
        savedModelId,
      });
    }

    if (!response.ok) {
      const code = pagesFetched > 0 ? 'pagination_interrupted_partial' : 'provider_unreachable';
      return makeResult({
        provider: prov,
        status: code,
        errorCode: code,
        errorMessage: `${cfg.label} respondeu HTTP ${response.status} ao listar modelos.`,
        models: sortModelsDeterministic(collected),
        pagesFetched,
        savedModelId,
      });
    }

    let body;
    try {
      body = await response.json();
    } catch {
      const code = pagesFetched > 0 ? 'pagination_interrupted_partial' : 'invalid_response';
      return makeResult({
        provider: prov,
        status: code,
        errorCode: code,
        errorMessage: `Resposta inválida (JSON) ao listar modelos em ${cfg.label}.`,
        models: sortModelsDeterministic(collected),
        pagesFetched,
        savedModelId,
      });
    }

    pagesFetched += 1;
    const rawItems = Array.isArray(body?.[cfg.itemsField]) ? body[cfg.itemsField] : [];
    for (const rawItem of rawItems) {
      const normalized = normalizeModelEntry(prov, rawItem);
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        collected.push(normalized);
      }
    }

    let nextCursor = null;
    if (prov === 'gemini') {
      const token = body?.[cfg.nextCursorField];
      if (typeof token === 'string' && token.trim()) {
        nextCursor = token.trim();
      }
    } else if (cfg.hasMoreField && body?.[cfg.hasMoreField] === true) {
      const lastId = body?.[cfg.nextCursorField];
      if (typeof lastId === 'string' && lastId.trim()) {
        nextCursor = lastId.trim();
      } else {
        return makeResult({
          provider: prov,
          status: 'pagination_interrupted_partial',
          errorCode: 'pagination_interrupted_partial',
          errorMessage: `O provedor ${cfg.label} indicou mais páginas (has_more=true), mas não enviou cursor.`,
          models: sortModelsDeterministic(collected),
          pagesFetched,
          savedModelId,
        });
      }
    }

    if (!nextCursor) {
      break;
    }

    if (seenCursors.has(nextCursor)) {
      return makeResult({
        provider: prov,
        status: 'pagination_loop_detected',
        errorCode: 'pagination_loop_detected',
        errorMessage: `Loop de paginação detectado ao listar modelos de ${cfg.label}.`,
        models: sortModelsDeterministic(collected),
        pagesFetched,
        savedModelId,
      });
    }

    seenCursors.add(nextCursor);
    cursor = nextCursor;

    if (pagesFetched >= maxPagesGuard) {
      return makeResult({
        provider: prov,
        status: 'pagination_interrupted_partial',
        errorCode: 'pagination_interrupted_partial',
        errorMessage: `Limite de segurança de ${maxPagesGuard} página(s) atingido ao consultar ${cfg.label}.`,
        models: sortModelsDeterministic(collected),
        pagesFetched,
        savedModelId,
      });
    }
  }

  const sorted = sortModelsDeterministic(collected);
  const status = sorted.length === 0 ? 'empty_catalog' : 'ok';
  const observedAt = new Date().toISOString();

  if (status === 'ok') {
    _catalogCache.set(cacheKey, {
      storedAt: Date.now(),
      payload: {
        provider: prov,
        status,
        models: sorted,
        pagesFetched,
        observedAt,
      },
    });
  }

  return makeResult({
    provider: prov,
    status,
    models: sorted,
    pagesFetched,
    observedAt,
    savedModelId,
  });
}

/**
 * Mescla opções estáticas do CLI do Studio com todos os modelos LLM descobertos na API (sem teto de 5),
 * preservando a escolha salva mesmo se o modelo estiver ausente/retirado do catálogo atual.
 * Em `apiMode: true`, exibe apenas os modelos reais da API (mais novos primeiro), sem rótulos legados de CLI.
 */
export function mergeStudioCatalogModels(staticModels = {}, catalog = null, savedModelId = '', { apiMode = false } = {}) {
  const items = Array.isArray(catalog?.models) ? catalog.models : [];
  const llmItems = apiMode
    ? ordenarModelosLlmRecentes(items)
    : items.filter((m) => m && typeof m.id === 'string' && m.category === 'llm');
  const merged = apiMode && llmItems.length > 0 ? {} : { ...staticModels };

  for (const m of llmItems) {
    if (!Object.hasOwn(merged, m.id)) {
      const label = m.displayName && m.displayName !== m.id ? `${m.displayName} (${m.id})` : m.id;
      merged[m.id] = apiMode ? label : `${label} — API (compat. CLI não confirmada)`;
    }
  }
  const saved = String(savedModelId || '').trim();
  if (saved && !Object.hasOwn(merged, saved) && MODEL_ID_PATTERN.test(saved)) {
    return { [saved]: `${saved} (salvo — verificar disponibilidade no catálogo)`, ...merged };
  }
  return merged;
}
