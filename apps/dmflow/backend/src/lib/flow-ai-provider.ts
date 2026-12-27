import { AI_MODELS, type AIProvider, type FlowEntryMode } from "@dmflow/flow-core";
import { GENERATION_INSTRUCTIONS, GENERATION_SCHEMA } from "./flow-ai-catalog";

export class GenerationError extends Error { constructor(message: string, public status = 422) { super(message); } }
export type GenerateArgs = { provider: AIProvider; model: string; key: string; description: string; entryMode?: FlowEntryMode; errors: string[]; previous?: unknown; signal: AbortSignal };
const endpoints = { openai: "https://api.openai.com/v1", anthropic: "https://api.anthropic.com/v1", gemini: "https://generativelanguage.googleapis.com/v1beta" };
function headers(provider: AIProvider, key: string): Record<string, string> {
  return provider === "openai" ? { Authorization: `Bearer ${key}` } : provider === "anthropic" ? { "x-api-key": key, "anthropic-version": "2023-06-01" } : { "x-goog-api-key": key };
}
async function jsonRequest(url: string, options: RequestInit) {
  let response: Response;
  try { response = await fetch(url, { ...options, redirect: "error" }); }
  catch { throw new GenerationError(options.signal?.aborted ? "A geração excedeu o tempo limite. Nenhum fluxo foi salvo." : "Não foi possível acessar o provedor. Tente novamente.", 502); }
  if (!response.ok) {
    await response.body?.cancel();
    throw new GenerationError(response.status === 401 || response.status === 403 ? "A chave não tem acesso ao provedor ou ao modelo escolhido." : response.status === 429 ? "Limite ou saldo do provedor atingido. Confira sua conta." : `O provedor recusou a solicitação (HTTP ${response.status}). Confira o modelo e tente novamente.`, 502);
  }
  const reader = response.body!.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 2_000_000) throw new GenerationError("Resposta do provedor excedeu o limite."); chunks.push(value); }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally { await reader.cancel().catch(() => {}); }
}
export async function availableModels(provider: AIProvider, key: string): Promise<string[]> {
  const signal = AbortSignal.timeout(15_000);
  const url = provider === "gemini" ? `${endpoints[provider]}/models?pageSize=1000` : `${endpoints[provider]}/models`;
  const data = await jsonRequest(url, { headers: headers(provider, key), signal });
  const ids = new Set<string>((data.data ?? data.models ?? []).map((m: any) => String(m.id ?? m.name).replace(/^models\//, "")));
  return AI_MODELS[provider].filter(id => ids.has(id));
}
export async function generateWithProvider(args: GenerateArgs): Promise<{ value: unknown; usage: unknown }> {
  const { provider, model, key, description, signal } = args;
  if (!(AI_MODELS[provider] as readonly string[]).includes(model)) throw new GenerationError("Modelo não permitido.", 400);
  const user = JSON.stringify({ description, entryMode: args.entryMode ?? "auto", ...(args.errors.length ? { validationErrors: args.errors, previous: args.previous } : {}) });
  let url: string, body: object;
  if (provider === "openai") {
    url = `${endpoints.openai}/responses`;
    body = { model, store: false, max_output_tokens: 12000, input: [{ role: "system", content: GENERATION_INSTRUCTIONS }, { role: "user", content: user }], text: { format: { type: "json_schema", name: "dmflow", strict: true, schema: GENERATION_SCHEMA } } };
  } else if (provider === "anthropic") {
    url = `${endpoints.anthropic}/messages`;
    body = { model, max_tokens: 12000, system: GENERATION_INSTRUCTIONS, messages: [{ role: "user", content: user }], output_config: { format: { type: "json_schema", schema: GENERATION_SCHEMA } } };
  } else {
    url = `${endpoints.gemini}/models/${encodeURIComponent(model)}:generateContent`;
    body = { systemInstruction: { parts: [{ text: GENERATION_INSTRUCTIONS }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { maxOutputTokens: 12000, responseMimeType: "application/json", responseJsonSchema: GENERATION_SCHEMA } };
  }
  const data = await jsonRequest(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers(provider, key) }, body: JSON.stringify(body), signal });
  let text = "";
  if (provider === "openai") {
    if (data.status !== "completed") throw new GenerationError("O modelo não concluiu a resposta. Tente simplificar a descrição.");
    text = (data.output ?? []).flatMap((item: any) => item.content ?? []).filter((part: any) => part.type === "output_text").map((part: any) => part.text).join("");
  } else if (provider === "anthropic") {
    if (data.stop_reason !== "end_turn") throw new GenerationError("O modelo interrompeu a resposta. Tente simplificar a descrição.");
    text = (data.content ?? []).filter((part: any) => part.type === "text").map((part: any) => part.text).join("");
  } else {
    if (data.candidates?.[0]?.finishReason !== "STOP") throw new GenerationError("O modelo não concluiu a resposta. Revise a descrição.");
    text = (data.candidates[0].content?.parts ?? []).filter((part: any) => !part.thought).map((part: any) => part.text ?? "").join("");
  }
  if (!text.trim()) throw new GenerationError("O provedor não retornou uma definição. Revise o pedido.");
  try { return { value: JSON.parse(text), usage: data.usage ?? data.usageMetadata ?? {} }; }
  catch { return { value: { invalidResponse: true }, usage: data.usage ?? data.usageMetadata ?? {} }; }
}
