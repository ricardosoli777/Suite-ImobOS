import { NextResponse } from 'next/server';

import { ErrorCodes } from '@madison/core/api/error-codes';
import { ApiError } from '@madison/core/api/errors';
import { getDb } from '@madison/core/db';
import { logger } from '@madison/core/logger';

import { BODY_LIMITS, readBytes } from '@/libs/api/body';
import { NO_STORE } from '@/libs/api/route';
import { isOidcAuth, readAuthConfig } from '@/libs/auth/config';
import { revokeSessionsByOidcSub, verifyKeycloakLogoutToken } from '@/libs/auth/server-auth';

/**
 * OIDC Back-Channel Logout 1.0 receiver for Keycloak (`MADISON_AUTH=oidc`).
 * Validates the signed `logout_token` via Keycloak JWKS and terminates all Madison sessions for that `sub`.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isOidcAuth()) {
    return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404, headers: NO_STORE });
  }
  try {
    const config = readAuthConfig();
    if (config.mode !== 'oidc') {
      return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404, headers: NO_STORE });
    }
    const raw = await readBytes(request, BODY_LIMITS.SIGN_IN);
    const params = new URLSearchParams(Buffer.from(raw).toString('utf8'));
    const logoutToken = params.get('logout_token')?.trim();
    if (!logoutToken) {
      return NextResponse.json({ ok: false, error: 'invalid_request' }, { status: 400, headers: NO_STORE });
    }
    const { sub } = await verifyKeycloakLogoutToken(logoutToken, config);
    await revokeSessionsByOidcSub(getDb(), sub);
    logger.info('[auth/backchannel-logout] sessions revoked');
    return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE });
  } catch (error) {
    if (error instanceof ApiError && error.code === ErrorCodes.PAYLOAD_TOO_LARGE) {
      return NextResponse.json({ ok: false, error: 'payload_too_large' }, { status: 413, headers: NO_STORE });
    }
    logger.warn('[auth/backchannel-logout] rejected logout token', { reason: error instanceof Error ? error.message : 'invalid' });
    return NextResponse.json({ ok: false, error: 'invalid_logout_token' }, { status: 400, headers: NO_STORE });
  }
}
