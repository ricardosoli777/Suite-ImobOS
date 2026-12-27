/**
 * Contrato versionado somente leitura de saúde e estado dos módulos (MP-063).
 * Nenhum adaptador acessa bancos de dados de outros módulos.
 */

export const ADAPTER_CONTRACT_VERSION = "1.0.0";

export type ModuleStatusCode = "healthy" | "degraded" | "unavailable" | "unconfigured";

export type ModuleAdapterId = "studio" | "madison" | "dmflow" | "klead" | "oferta-ativa";

export interface ModuleAdapterDefinition {
  readonly id: ModuleAdapterId;
  readonly label: string;
  readonly subdomain: string;
  readonly envPrefix: string;
}

export interface ModuleAdapterConfig {
  readonly id: ModuleAdapterId;
  readonly label: string;
  readonly subdomain: string;
  readonly endpointUrl: string;
  readonly authToken: string;
  readonly disabled: boolean;
  readonly timeoutMs: number;
}

export interface ModuleStatusSnapshot {
  readonly contractVersion: "1.0.0";
  readonly moduleId: ModuleAdapterId;
  readonly label: string;
  readonly url: string;
  readonly status: ModuleStatusCode;
  readonly observedAt: string;
  readonly stale: boolean;
  readonly reason: string;
  readonly version: string | null;
  readonly capabilities: readonly string[];
  readonly directDbAccess: false;
}

export interface ModulesHealthResponse {
  readonly contractVersion: "1.0.0";
  readonly rootDomain: string;
  readonly observedAt: string;
  readonly modules: readonly ModuleStatusSnapshot[];
}

export interface CachedModuleEntry {
  readonly snapshot: ModuleStatusSnapshot;
  readonly cachedAtMs: number;
}
