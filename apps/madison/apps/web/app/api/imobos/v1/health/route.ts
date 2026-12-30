import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { getDb } from '@madison/core/db';
import { logger } from '@madison/core/logger';

import { NO_STORE } from '@/libs/api/route';

const KEEP_MS = 5_000;
let last: { ok: boolean; at: number } | null = null;

function answer(ok: boolean): NextResponse {
  const timestamp = new Date().toISOString();
  return ok
    ? NextResponse.json({ ok: true, service: 'madison', status: 'ok', timestamp }, { headers: NO_STORE })
    : NextResponse.json({ ok: false, service: 'madison', status: 'unavailable', timestamp }, { status: 503, headers: NO_STORE });
}

/**
 * Minimal imobOS suite health adapter (`MP-054`): verifies database connectivity with zero secrets or PII.
 */
export async function GET(): Promise<NextResponse> {
  const age = last ? Date.now() - last.at : KEEP_MS;
  if (last && age >= 0 && age < KEEP_MS) return answer(last.ok);
  let ok = true;
  try {
    await getDb().execute(sql`select now()`);
  } catch (error) {
    ok = false;
    logger.warn('imobOS health check: database did not answer', { error });
  }
  last = { ok, at: Date.now() };
  return answer(ok);
}
