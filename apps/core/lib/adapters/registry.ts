/**
 * Registro e execução somente leitura dos adaptadores de estado dos 5 módulos (MP-063).
 * - Compatível com Node 24 type-stripping (somente `import type`, sem enums).
 * - Zero acesso direto a bancos de dados externos (`directDbAccess: false`).
 * - Zero métricas fictícias e zero vazamento de tokens/segredos.
 */

import type {
  CachedModuleEntry,
  ModuleAdapterConfig,
  ModuleAdapterDefinition,
  ModuleAdapterId,
  ModuleStatusCode,
  ModuleStatusSnapshot,
  ModulesHealthResponse,
} from "./types.ts";

export const ADAPTER_CONTRACT_VERSION = "1.0.0";
export const DEFAULT_TIMEOUT_MS = 2500;
export const DEFAULT_CACHE_TTL_MS = 30_000;

const VALID_STATUS_CODES: ReadonlySet<ModuleStatusCode> = new Set([
  "healthy",
  "degraded",
  "unavailable",
  "unconfigured",
]);

export const MODULE_ADAPTER_DEFINITIONS: readonly ModuleAdapterDefinition[] = Object.freeze([
  { id: "studio", label: "Conteúdo", subdomain: "studio", envPrefix: "STUDIO" },
  { id: "madison", label: "Anúncios", subdomain: "ads", envPrefix: "MADISON" },
  { id: "dmflow", label: "Automação", subdomain: "dmflow", envPrefix: "DMFLOW" },
  { id: "klead", label: "CRM", subdomain: "crm", envPrefix: "KLEAD" },
  { id: "oferta-ativa", label: "Prospecção", subdomain: "oferta", envPrefix: "OFERTA_ATIVA" },
]);

function normalizeDomain(raw: string | undefined): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return cleaned || "imobos.win";
}

function modulePublicUrl(subdomain: string, rootDomain: string): string {
  const scheme = rootDomain.endsWith(".local") || rootDomain.startsWith("localhost") ? "http" : "https";
  return `${scheme}://${subdomain}.${rootDomain}/`;
}

function parseBoolEnv(raw: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((raw ?? "").trim().toLowerCase());
}

export function loadAdapterConfigsFromEnv(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): ModuleAdapterConfig[] {
  const defaultTimeout = Number.parseInt((env.IMOBOS_ADAPTER_TIMEOUT_MS ?? "").trim(), 10);
  const timeoutMs = Number.isFinite(defaultTimeout) && defaultTimeout > 0 ? defaultTimeout : DEFAULT_TIMEOUT_MS;

  return MODULE_ADAPTER_DEFINITIONS.map((def) => ({
    id: def.id,
    label: def.label,
    subdomain: def.subdomain,
    endpointUrl: (env[`IMOBOS_ADAPTER_${def.envPrefix}_URL`] ?? "").trim(),
    authToken: (env[`IMOBOS_ADAPTER_${def.envPrefix}_TOKEN`] ?? "").trim(),
    disabled: parseBoolEnv(env[`IMOBOS_ADAPTER_${def.envPrefix}_DISABLED`]),
    timeoutMs,
  }));
}

function makeSnapshot(
  config: ModuleAdapterConfig,
  rootDomain: string,
  status: ModuleStatusCode,
  observedAt: string,
  reason: string,
  extra?: { stale?: boolean; version?: string | null; capabilities?: string[] }
): ModuleStatusSnapshot {
  return {
    contractVersion: ADAPTER_CONTRACT_VERSION,
    moduleId: config.id,
    label: config.label,
    url: modulePublicUrl(config.subdomain, rootDomain),
    status,
    observedAt,
    stale: Boolean(extra?.stale),
    reason,
    version: extra?.version ?? null,
    capabilities: extra?.capabilities ?? [],
    directDbAccess: false,
  };
}

function fallbackFromCacheOrUnavailable(
  config: ModuleAdapterConfig,
  rootDomain: string,
  cache: Map<ModuleAdapterId, CachedModuleEntry> | undefined,
  nowMs: number,
  cacheTtlMs: number,
  observedAt: string,
  fallbackReason: string
): ModuleStatusSnapshot {
  const cached = cache?.get(config.id);
  if (cached) {
    const ageMs = nowMs - cached.cachedAtMs;
    if (ageMs <= cacheTtlMs) {
      return {
        ...cached.snapshot,
        stale: false,
        reason: "Estado recente obtido do cache dentro do TTL.",
      };
    }
    return {
      ...cached.snapshot,
      status: "degraded",
      stale: true,
      reason: "Usando estado em cache expirado; módulo inacessível no momento.",
    };
  }
  return makeSnapshot(config, rootDomain, "unavailable", observedAt, fallbackReason);
}

export interface ProbeOptions {
  readonly fetchImpl?: typeof fetch;
  readonly cache?: Map<ModuleAdapterId, CachedModuleEntry>;
  readonly nowMs?: number;
  readonly cacheTtlMs?: number;
  readonly rootDomain?: string;
}

export async function probeModuleAdapter(
  config: ModuleAdapterConfig,
  options: ProbeOptions = {}
): Promise<ModuleStatusSnapshot> {
  const rootDomain = normalizeDomain(options.rootDomain);
  const nowMs = options.nowMs ?? Date.now();
  const observedAt = new Date(nowMs).toISOString();
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const fetchFn = options.fetchImpl ?? fetch;

  if (config.disabled) {
    return makeSnapshot(
      config,
      rootDomain,
      "unavailable",
      observedAt,
      "Adaptador desativado por configuração; módulo segue acessível diretamente."
    );
  }

  if (!config.endpointUrl || !config.authToken) {
    return makeSnapshot(
      config,
      rootDomain,
      "unconfigured",
      observedAt,
      "Adaptador de saúde não configurado."
    );
  }

  let response: Response;
  try {
    response = await fetchFn(config.endpointUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.authToken}`,
        Accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch {
    return fallbackFromCacheOrUnavailable(
      config,
      rootDomain,
      options.cache,
      nowMs,
      cacheTtlMs,
      observedAt,
      "Tempo limite excedido ou módulo indisponível."
    );
  }

  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel().catch(() => {});
    return makeSnapshot(
      config,
      rootDomain,
      "unavailable",
      observedAt,
      "Falha de autenticação no adaptador de saúde."
    );
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return fallbackFromCacheOrUnavailable(
      config,
      rootDomain,
      options.cache,
      nowMs,
      cacheTtlMs,
      observedAt,
      `Módulo respondeu HTTP ${response.status}.`
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return makeSnapshot(
      config,
      rootDomain,
      "degraded",
      observedAt,
      "Resposta fora do contrato versionado v1 (JSON inválido)."
    );
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return makeSnapshot(
      config,
      rootDomain,
      "degraded",
      observedAt,
      "Resposta fora do contrato versionado v1."
    );
  }

  const record = payload as Record<string, unknown>;
  const rawVersion = record.contractVersion;
  const rawStatus = record.status;
  if (
    rawVersion !== ADAPTER_CONTRACT_VERSION ||
    typeof rawStatus !== "string" ||
    !VALID_STATUS_CODES.has(rawStatus as ModuleStatusCode)
  ) {
    return makeSnapshot(
      config,
      rootDomain,
      "degraded",
      observedAt,
      "Resposta fora do contrato versionado v1."
    );
  }

  const version = typeof record.version === "string" && record.version.trim() ? record.version.trim() : null;
  const capabilities = Array.isArray(record.capabilities)
    ? record.capabilities.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const snapObservedAt =
    typeof record.observedAt === "string" && !Number.isNaN(Date.parse(record.observedAt))
      ? record.observedAt
      : observedAt;

  const snapshot = makeSnapshot(
    config,
    rootDomain,
    rawStatus as ModuleStatusCode,
    snapObservedAt,
    typeof record.reason === "string" && record.reason.trim()
      ? record.reason.trim()
      : "Estado verificado via adaptador somente leitura v1.",
    { stale: false, version, capabilities }
  );

  options.cache?.set(config.id, { snapshot, cachedAtMs: nowMs });
  return snapshot;
}

export interface CollectOptions extends ProbeOptions {
  readonly env?: Record<string, string | undefined>;
}

const _defaultCache = new Map<ModuleAdapterId, CachedModuleEntry>();

export async function collectSuiteModuleStatuses(
  options: CollectOptions = {}
): Promise<ModulesHealthResponse> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const rootDomain = normalizeDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  const nowMs = options.nowMs ?? Date.now();
  const observedAt = new Date(nowMs).toISOString();
  const cache = options.cache ?? _defaultCache;
  const configs = loadAdapterConfigsFromEnv(env);

  const modules = await Promise.all(
    configs.map((cfg) =>
      probeModuleAdapter(cfg, {
        fetchImpl: options.fetchImpl,
        cache,
        nowMs,
        cacheTtlMs: options.cacheTtlMs,
        rootDomain,
      })
    )
  );

  return {
    contractVersion: ADAPTER_CONTRACT_VERSION,
    rootDomain,
    observedAt,
    modules,
  };
}
