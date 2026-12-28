import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  availableModels,
  clearCatalogCache,
  fetchProviderCatalog,
  generateWithProvider,
  GenerationError,
} from "../flow-ai-provider";

beforeEach(() => {
  clearCatalogCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("provedores IA estruturados e catálogo dinâmico (MP-087)", () => {
  it.each([
    ["gemini", "gemini-9-dynamic-pro"],
    ["openai", "gpt-9-dynamic"],
    ["anthropic", "claude-9-dynamic"],
  ] as const)("%s aceita modelo inédito fora da lista estática com schema estruturado e chave só no header", async (provider, model) => {
    const value = { name: "Teste" };
    const text = JSON.stringify(value);
    const response =
      provider === "openai"
        ? { status: "completed", output: [{ type: "reasoning" }, { content: [{ type: "output_text", text }] }], usage: { input_tokens: 2 } }
        : provider === "anthropic"
          ? { stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 2 } }
          : { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 2 } };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(response)));
    vi.stubGlobal("fetch", fetchMock);
    const res = await generateWithProvider({
      provider,
      model,
      key: "secret-test-key",
      description: "Oi",
      entryMode: "dm_default",
      errors: [],
      signal: AbortSignal.timeout(1000),
    });
    expect(res.value).toEqual(value);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).not.toContain("secret-test-key");
    expect(options.body).not.toContain("secret-test-key");
    const body = JSON.parse(options.body);
    const user =
      provider === "openai"
        ? body.input[1].content
        : provider === "anthropic"
          ? body.messages[0].content
          : body.contents[0].parts[0].text;
    expect(JSON.parse(user).entryMode).toBe("dm_default");
    if (provider === "openai") expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
    if (provider === "anthropic") expect(body.output_config.format.type).toBe("json_schema");
    if (provider === "gemini") expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("gemini pagina múltiplas páginas (> 5 modelos), usa apenas GET e classifica não-LLM", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            models: [
              { name: "models/gemini-4-a", supportedGenerationMethods: ["generateContent"] },
              { name: "models/gemini-4-b", supportedGenerationMethods: ["generateContent"] },
              { name: "models/gemini-4-c", supportedGenerationMethods: ["generateContent"] },
              { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
            ],
            nextPageToken: "page-2",
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            models: [
              { name: "models/gemini-4-d", supportedGenerationMethods: ["generateContent"] },
              { name: "models/gemini-4-e", supportedGenerationMethods: ["generateContent"] },
              { name: "models/gemini-4-f", supportedGenerationMethods: ["generateContent"] },
              { name: "models/imagen-4.0", supportedGenerationMethods: ["predict"] },
              { name: "models/veo-3.0", supportedGenerationMethods: ["predictLongRunning"] },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const catalog = await fetchProviderCatalog("gemini", "private-gem-key", { scopeId: "ws-1" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(call => (call[1]?.method ?? "GET") === "GET")).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toContain("pageSize=100");
    expect(fetchMock.mock.calls[1][0]).toContain("pageToken=page-2");
    expect(catalog.status).toBe("ok");
    expect(catalog.pagesFetched).toBe(2);
    expect(catalog.models).toHaveLength(6);
    expect(catalog.totalCount).toBe(9);
    expect(catalog.items.find(i => i.id === "text-embedding-004")).toMatchObject({ modality: "embeddings", compatible: false });
    expect(catalog.items.find(i => i.id === "imagen-4.0")).toMatchObject({ modality: "image", compatible: false });
    expect(catalog.items.find(i => i.id === "veo-3.0")).toMatchObject({ modality: "video", compatible: false });
    expect(catalog.items.find(i => i.id === "gemini-4-a")).toMatchObject({
      modality: "llm",
      compatible: true,
      costTier: "unknown",
      capabilities: { textGeneration: "supported", structuredJson: "unknown" },
    });
  });

  it("anthropic pagina com after_id e has_more (> 5 modelos)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: "claude-a", created_at: "2026-10-01T00:00:00Z" },
              { id: "claude-b", created_at: "2026-10-02T00:00:00Z" },
              { id: "claude-c", created_at: "2026-10-03T00:00:00Z" },
            ],
            has_more: true,
            last_id: "claude-c",
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: "claude-d", created_at: "2026-10-04T00:00:00Z" },
              { id: "claude-e", created_at: "2026-10-05T00:00:00Z" },
              { id: "claude-f", created_at: "2026-10-06T00:00:00Z" },
            ],
            has_more: false,
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const catalog = await fetchProviderCatalog("anthropic", "private-ant-key");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("after_id=claude-c");
    expect(catalog.models).toHaveLength(6);
    expect(catalog.models[0]).toBe("claude-f");
  });

  it("openai pagina com after e has_more (> 5 modelos) e classifica whisper como áudio", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: "gpt-a", created: 100 },
              { id: "gpt-b", created: 200 },
              { id: "gpt-c", created: 300 },
              { id: "whisper-1", created: 350 },
            ],
            has_more: true,
            last_id: "whisper-1",
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: "gpt-d", created: 400 },
              { id: "gpt-e", created: 500 },
              { id: "gpt-f", created: 600 },
            ],
            has_more: false,
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const catalog = await fetchProviderCatalog("openai", "private-oai-key");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("after=whisper-1");
    expect(catalog.models).toHaveLength(6);
    expect(catalog.items.find(i => i.id === "whisper-1")).toMatchObject({ modality: "audio", compatible: false });
  });

  it("detecta loop de paginação e interrupção parcial na página 2", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ models: [{ name: "models/g1" }], nextPageToken: "dup" })))
        .mockResolvedValueOnce(new Response(JSON.stringify({ models: [{ name: "models/g2" }], nextPageToken: "dup" }))),
    );
    await expect(fetchProviderCatalog("gemini", "loop-key")).rejects.toMatchObject({
      code: "pagination_loop_detected",
      status: 502,
    });

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ models: [{ name: "models/g1" }], nextPageToken: "p2" })))
        .mockRejectedValueOnce(new Error("network drop")),
    );
    await expect(fetchProviderCatalog("gemini", "partial-key")).rejects.toMatchObject({
      code: "pagination_interrupted_partial",
      status: 502,
    });
  });

  it("401/403 retornam 502 (sem deslogar DMFlow), invalidam cache e 429 informa quota", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: "gpt-cached" }] })))
      .mockResolvedValueOnce(new Response("secret-test response body", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const ok = await fetchProviderCatalog("openai", "secret-test", { scopeId: "ws-a" });
    expect(ok.cacheHit).toBe(false);
    expect(ok.models).toEqual(["gpt-cached"]);

    const cached = await fetchProviderCatalog("openai", "secret-test", { scopeId: "ws-a" });
    expect(cached.cacheHit).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(
      fetchProviderCatalog("openai", "secret-test", { scopeId: "ws-a", bypassCache: true }),
    ).rejects.toMatchObject({
      status: 502,
      code: "invalid_or_revoked_key",
    });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("quota", { status: 429 })));
    await expect(availableModels("openai", "quota-key")).rejects.toMatchObject({
      status: 502,
      code: "rate_limited_or_quota_exceeded",
    });

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("secret-test")));
    await expect(availableModels("openai", "secret-test")).rejects.toThrow("Não foi possível acessar");
  });

  it("catálogo vazio retorna empty_catalog e cache é isolado por workspace e chave", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [{ name: "models/gemini-other" }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [{ name: "models/gemini-ws2" }] })));
    vi.stubGlobal("fetch", fetchMock);

    const empty = await fetchProviderCatalog("gemini", "key-1", { scopeId: "ws-1" });
    expect(empty.status).toBe("empty_catalog");
    expect(empty.models).toEqual([]);

    const otherKey = await fetchProviderCatalog("gemini", "key-2", { scopeId: "ws-1" });
    expect(otherKey.cacheHit).toBe(false);
    expect(otherKey.models).toEqual(["gemini-other"]);

    const otherScope = await fetchProviderCatalog("gemini", "key-2", { scopeId: "ws-2" });
    expect(otherScope.cacheHit).toBe(false);
    expect(otherScope.models).toEqual(["gemini-ws2"]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("rejeita identificador de modelo com caracteres inválidos", async () => {
    await expect(
      generateWithProvider({
        provider: "gemini",
        model: "../evil model",
        key: "key",
        description: "Oi",
        errors: [],
        signal: AbortSignal.timeout(1000),
      }),
    ).rejects.toBeInstanceOf(GenerationError);
  });
});
