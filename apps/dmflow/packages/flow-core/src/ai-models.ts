// Contrato dinâmico de catálogo de modelos de IA (ai-catalog-v1 / MP-085).
// A disponibilidade real é sempre obtida via GET paginado na API do provedor
// com a chave do usuário, sem teto nominal e sem bloqueio por lista estática.
export const AI_PROVIDERS = ["gemini", "openai", "anthropic"] as const;
export type AIProvider = (typeof AI_PROVIDERS)[number];
export const DEFAULT_AI_PROVIDER: AIProvider = "gemini";

export const MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;

export function isValidModelId(id: string): boolean {
  return typeof id === "string" && MODEL_ID_PATTERN.test(id.trim());
}

export type AIModelModality = "llm" | "embeddings" | "audio" | "image" | "video" | "unknown";
export type AICapabilityState = "supported" | "unsupported" | "unknown";
export type AICostTier = "free_eligible_confirmed" | "paid_only_confirmed" | "unknown";
export type AICatalogStatus =
  | "ok"
  | "invalid_or_revoked_key"
  | "rate_limited_or_quota_exceeded"
  | "empty_catalog"
  | "pagination_loop_detected"
  | "pagination_interrupted_partial"
  | "model_retired_or_unavailable";

export interface AICatalogModel {
  id: string;
  provider: AIProvider;
  displayName: string;
  modality: AIModelModality;
  compatible: boolean;
  incompatibilityReason: string | null;
  createdAt: string | null;
  capabilities: {
    textGeneration: AICapabilityState;
    structuredJson: AICapabilityState;
  };
  costTier: AICostTier;
}

export interface AICatalogResult {
  schemaVersion: "1.0.0";
  provider: AIProvider;
  status: AICatalogStatus;
  models: string[];
  items: AICatalogModel[];
  totalCount: number;
  compatibleCount: number;
  pagesFetched: number;
  fetchedAt: string;
  cacheHit: boolean;
}

// Referência legada/dicas iniciais não bloqueantes — nunca deve filtrar ou
// impedir o uso de modelos retornados dinamicamente pela API do provedor.
export const AI_MODELS: Record<AIProvider, readonly string[]> = {
  gemini: ["gemini-4-argon", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"],
  openai: ["gpt-6.1-sol", "gpt-6.1-terra", "gpt-6-astra", "gpt-6-luna"],
  anthropic: ["claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
};
