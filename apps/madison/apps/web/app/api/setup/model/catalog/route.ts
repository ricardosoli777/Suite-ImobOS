import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getDb } from '@madison/core/db';
import { fetchMadisonProviderCatalog, readStoredAnthropicKey, readStoredProviderKey } from '@madison/core/madison';
import { MODEL_PROVIDERS, type ModelProvider } from '@madison/core/madison/providers/providers';

import { NO_STORE, withApiErrors } from '@/libs/api/route';
import { requireSetupApi } from '@/libs/setup/require-setup-api';

export const maxDuration = 30;

const querySchema = z.object({
  provider: z.enum(MODEL_PROVIDERS).default('gemini'),
  refresh: z.enum(['0', '1', 'true', 'false']).optional(),
});

async function resolveProviderKey(provider: ModelProvider): Promise<string> {
  if (provider === 'gemini') {
    return (await readStoredProviderKey(getDb, 'gemini')) ?? process.env.GEMINI_API_KEY?.trim() ?? '';
  }
  if (provider === 'codex') {
    return (await readStoredProviderKey(getDb, 'openai')) ?? process.env.OPENAI_API_KEY?.trim() ?? '';
  }
  return (await readStoredAnthropicKey(getDb)) ?? process.env.ANTHROPIC_API_KEY?.trim() ?? '';
}

/**
 * Dynamic provider model catalog (`GET /models` pagination only, zero POST generation calls).
 * Keys stay strictly server-side and are never included in responses or logs.
 */
export const GET = withApiErrors('setup/model/catalog', async (request: Request) => {
  await requireSetupApi();
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    provider: url.searchParams.get('provider') ?? undefined,
    refresh: url.searchParams.get('refresh') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: { message: 'Choose gemini, claude or codex.' } }, { status: 400, headers: NO_STORE });
  }
  const { provider, refresh } = parsed.data;
  const bypassCache = refresh === '1' || refresh === 'true';
  const key = await resolveProviderKey(provider);
  const catalog = await fetchMadisonProviderCatalog(provider, key, {
    scopeId: 'self-hosted',
    bypassCache,
  });
  return NextResponse.json({ catalog }, { headers: NO_STORE });
});
