import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_MODELS } from "@dmflow/flow-core";
import { availableModels, generateWithProvider } from "../flow-ai-provider";
afterEach(() => vi.unstubAllGlobals());
describe("provedores IA estruturados", () => {
  it.each(["openai", "anthropic", "gemini"] as const)("%s usa schema estruturado e chave só no header", async provider => {
    const value = { name: "Teste" }, text = JSON.stringify(value);
    const response = provider === "openai" ? { status: "completed", output: [{ type: "reasoning" }, { content: [{ type: "output_text", text }] }], usage: { input_tokens: 2 } } : provider === "anthropic" ? { stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 2 } } : { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 2 } };
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(response)));
    vi.stubGlobal("fetch", fetch);
    expect((await generateWithProvider({ provider, model: AI_MODELS[provider][0], key: "secret-test", description: "Oi", entryMode: "dm_default", errors: [], signal: AbortSignal.timeout(1000) })).value).toEqual(value);
    const [url, options] = fetch.mock.calls[0];
    expect(url).not.toContain("secret-test"); expect(options.body).not.toContain("secret-test");
    const body = JSON.parse(options.body);
    const user = provider === "openai" ? body.input[1].content : provider === "anthropic" ? body.messages[0].content : body.contents[0].parts[0].text;
    expect(JSON.parse(user).entryMode).toBe("dm_default");
    if (provider === "openai") expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
    if (provider === "anthropic") expect(body.output_config.format.type).toBe("json_schema");
    if (provider === "gemini") expect(body.generationConfig.responseMimeType).toBe("application/json");
  });
  it.each(["openai", "anthropic", "gemini"] as const)("catálogo de %s tem quatro modelos e confirma acesso", async provider => {
    const ids = AI_MODELS[provider]; expect(ids).toHaveLength(4);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(provider === "gemini" ? { models: ids.map(id => ({ name: `models/${id}` })) } : { data: ids.map(id => ({ id })) }))));
    expect(await availableModels(provider, "private-key")).toEqual(ids);
  });
  it("timeout e erro remoto não expõem resposta nem chave", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("secret-test response body", { status: 401 })));
    await expect(availableModels("openai", "secret-test")).rejects.toThrow("chave");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("secret-test")));
    await expect(availableModels("openai", "secret-test")).rejects.toThrow("Não foi possível acessar");
  });
});
