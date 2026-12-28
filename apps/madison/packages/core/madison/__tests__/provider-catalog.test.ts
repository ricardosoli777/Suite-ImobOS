import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearMadisonCatalogCache, fetchMadisonProviderCatalog } from '../providers/catalog';

beforeEach(() => {
  clearMadisonCatalogCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Madison dynamic provider catalog (MP-088)', () => {
  it('returns missing_key without network call when no key is configured', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const result = await fetchMadisonProviderCatalog('gemini', '   ', { fetchImpl });
    expect(result.status).toBe('missing_key');
    expect(result.models).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('paginates gemini (> 5 new models), uses GET only and classifies non-LLM models', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          models: [
            { name: 'models/gemini-9-a', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-9-b', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-9-c', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
          ],
          nextPageToken: 'page-2',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          models: [
            { name: 'models/gemini-9-d', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-9-e', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-9-f', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/imagen-4.0', supportedGenerationMethods: ['predict'] },
            { name: 'models/veo-3.0', supportedGenerationMethods: ['predictLongRunning'] },
          ],
        }),
      );
    const result = await fetchMadisonProviderCatalog('gemini', 'test-gemini-key-0123456789abcdef', {
      scopeId: 'self-hosted',
      env: { MADISON_GEMINI_URL: 'http://gemini.test' },
      fetchImpl,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe('http://gemini.test/v1beta/models?pageSize=100');
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain('pageToken=page-2');
    expect(result.status).toBe('ok');
    expect(result.pagesFetched).toBe(2);
    expect(result.models).toHaveLength(6);
    expect(result.items.find((i) => i.id === 'text-embedding-004')).toMatchObject({ modality: 'embeddings', compatible: false });
    expect(result.items.find((i) => i.id === 'imagen-4.0')).toMatchObject({ modality: 'image', compatible: false });
    expect(result.items.find((i) => i.id === 'veo-3.0')).toMatchObject({ modality: 'video', compatible: false });
    expect(result.items.find((i) => i.id === 'gemini-9-a')).toMatchObject({
      modality: 'llm',
      compatible: true,
      costTier: 'unknown',
      capabilities: { textGeneration: 'supported', cliCompatible: 'unknown' },
      createdAt: null,
    });
  });

  it('paginates claude (after_id/has_more) and codex (after/has_more) with deterministic sort', async () => {
    const claudeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'claude-dyn-1', created_at: '2026-11-01T00:00:00Z' },
            { id: 'claude-dyn-2', created_at: '2026-11-02T00:00:00Z' },
            { id: 'claude-dyn-3', created_at: '2026-11-03T00:00:00Z' },
          ],
          has_more: true,
          last_id: 'claude-dyn-3',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'claude-dyn-4', created_at: '2026-11-04T00:00:00Z' },
            { id: 'claude-dyn-5', created_at: '2026-11-05T00:00:00Z' },
            { id: 'claude-dyn-6', created_at: '2026-11-06T00:00:00Z' },
          ],
          has_more: false,
        }),
      );
    const claude = await fetchMadisonProviderCatalog('claude', 'sk-ant-test-key', {
      env: { MADISON_ANTHROPIC_URL: 'http://anthropic.test' },
      fetchImpl: claudeFetch,
    });
    expect(claude.models).toHaveLength(6);
    expect(claude.models[0]).toBe('claude-dyn-6');
    expect(String(claudeFetch.mock.calls[1]?.[0])).toContain('after_id=claude-dyn-3');

    const codexFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'gpt-dyn-1', created: 100 },
            { id: 'gpt-dyn-2', created: 200 },
            { id: 'whisper-1', created: 250 },
          ],
          has_more: true,
          last_id: 'whisper-1',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'gpt-dyn-3', created: 300 },
            { id: 'gpt-dyn-4', created: 400 },
            { id: 'gpt-dyn-5', created: 500 },
            { id: 'gpt-dyn-6', created: 600 },
          ],
          has_more: false,
        }),
      );
    const codex = await fetchMadisonProviderCatalog('codex', 'sk-test-openai-key', {
      env: { MADISON_OPENAI_URL: 'http://openai.test' },
      fetchImpl: codexFetch,
    });
    expect(codex.models).toHaveLength(6);
    expect(codex.models[0]).toBe('gpt-dyn-6');
    expect(codex.items.find((i) => i.id === 'whisper-1')).toMatchObject({ modality: 'audio', compatible: false });
  });

  it('detects pagination loop and partial failure on page 2', async () => {
    const loopFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/g1' }], nextPageToken: 'dup' }))
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/g2' }], nextPageToken: 'dup' }));
    const loop = await fetchMadisonProviderCatalog('gemini', 'key-loop-test', { fetchImpl: loopFetch });
    expect(loop.status).toBe('pagination_loop_detected');

    const partialFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/g1' }], nextPageToken: 'p2' }))
      .mockRejectedValueOnce(new Error('network drop'));
    const partial = await fetchMadisonProviderCatalog('gemini', 'key-partial-test', { fetchImpl: partialFetch });
    expect(partial.status).toBe('pagination_interrupted_partial');
    expect(partial.pagesFetched).toBe(1);
    expect(partial.models).toEqual([]);
  });

  it('handles 401/403 (invalidates cache, no leak), 429 (no paid fallback), empty_catalog and cache isolation', async () => {
    const secret = 'secret-gemini-value-should-not-leak';
    const okFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/gemini-cached' }] }))
      .mockResolvedValueOnce(new Response(`bad key ${secret}`, { status: 401 }));
    const first = await fetchMadisonProviderCatalog('gemini', secret, { scopeId: 'ws-1', fetchImpl: okFetch });
    expect(first.cacheHit).toBe(false);
    const second = await fetchMadisonProviderCatalog('gemini', secret, { scopeId: 'ws-1', fetchImpl: okFetch });
    expect(second.cacheHit).toBe(true);
    expect(okFetch).toHaveBeenCalledTimes(1);

    const otherScope = await fetchMadisonProviderCatalog('gemini', secret, {
      scopeId: 'ws-2',
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ models: [] })),
    });
    expect(otherScope.cacheHit).toBe(false);
    expect(otherScope.status).toBe('empty_catalog');

    const revoked = await fetchMadisonProviderCatalog('gemini', secret, {
      scopeId: 'ws-1',
      bypassCache: true,
      fetchImpl: okFetch,
    });
    expect(revoked.status).toBe('invalid_or_revoked_key');
    expect(JSON.stringify(revoked)).not.toContain(secret);

    const limited = await fetchMadisonProviderCatalog('codex', 'sk-quota-key', {
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('quota', { status: 429 })),
    });
    expect(limited.status).toBe('rate_limited_or_quota_exceeded');
    expect(limited.models).toEqual([]);
  });
});
