import { generateKeyPairSync, sign } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Database, madisonAuthAccounts, madisonAuthSessions, madisonAuthUsers } from '@madison/core/db';

import { readAuthConfig, type OidcAuthConfig } from '../config';
import {
  createServerAuth,
  IMOBOS_PROVIDER_ID,
  mapOidcProfile,
  resetOidcJwksCache,
  revokeSessionsByOidcSub,
  verifyKeycloakLogoutToken,
} from '../server-auth';
import { cookieHeader, createTestDatabase, landingOf, MADISON, STAFF_DOMAIN } from './sign-in-harness';

const ISSUER = 'https://auth.imobos.test/realms/imobos';
const ALLOWED_EMAIL = `owner@${STAFF_DOMAIN}`;
const ALLOWED_SUB = '031f5521-856c-4ca5-9a43-d5194e27b67c';

const oidcConfig: OidcAuthConfig = {
  mode: 'oidc',
  issuer: ISSUER,
  clientId: 'imobos-ads',
  clientSecret: 'oidc-test-secret',
  secret: 'a-test-secret-that-is-long-enough-for-better-auth-0123456789',
  baseUrl: MADISON,
  allowedEmails: [ALLOWED_EMAIL],
  allowedSubs: [ALLOWED_SUB],
};

const OIDC_USER = {
  sub: ALLOWED_SUB,
  name: 'Ricardo',
  preferred_username: 'ricardo',
  email: ALLOWED_EMAIL.toUpperCase(),
  email_verified: true,
};

let db: Database;

beforeAll(async () => {
  db = await createTestDatabase();
});

beforeEach(async () => {
  resetOidcJwksCache();
  await db.delete(madisonAuthSessions);
  await db.delete(madisonAuthAccounts);
  await db.delete(madisonAuthUsers);
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetOidcJwksCache();
});

function fakeKeycloak(userinfo: Record<string, unknown>) {
  const tokenRequests: Array<{ authorization: string | null; body: URLSearchParams }> = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (request.url === `${ISSUER}/protocol/openid-connect/token`) {
      tokenRequests.push({
        authorization: request.headers.get('authorization'),
        body: new URLSearchParams(await request.text()),
      });
      return Response.json({
        access_token: 'kc-access-1',
        refresh_token: 'kc-refresh-1',
        token_type: 'Bearer',
        expires_in: 300,
        scope: 'openid profile email',
      });
    }
    if (request.url === `${ISSUER}/protocol/openid-connect/userinfo`) {
      if (request.headers.get('authorization') !== 'Bearer kc-access-1') {
        return new Response('unauthorized', { status: 401 });
      }
      return Response.json(userinfo);
    }
    return new Response('not found', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchImpl);
  return { tokenRequests, fetchImpl };
}

async function oidcSignIn(
  auth: ReturnType<typeof createServerAuth>,
  userinfo: Record<string, unknown>,
  answer: Record<string, string> = { code: 'kc-code-1' },
) {
  const kc = fakeKeycloak(userinfo);
  const start = await auth.handler(
    new Request(`${MADISON}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: MADISON },
      body: JSON.stringify({ provider: IMOBOS_PROVIDER_ID, callbackURL: '/', errorCallbackURL: '/' }),
    }),
  );
  if (start.status !== 200) throw new Error(`OIDC login did not start: ${start.status}`);
  const authorizeUrl = new URL(((await start.json()) as { url: string }).url);
  const state = authorizeUrl.searchParams.get('state');
  const callbackUrl = new URL(authorizeUrl.searchParams.get('redirect_uri')!);
  callbackUrl.search = new URLSearchParams({ ...answer, state: state! }).toString();
  const callback = await auth.handler(new Request(callbackUrl, { headers: { Cookie: cookieHeader(start) } }));
  return { authorizeUrl, callback, tokenRequests: kc.tokenRequests };
}

function makeJwt(
  payload: Record<string, unknown>,
  privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'],
  header: Record<string, unknown> = { alg: 'RS256', typ: 'JWT', kid: 'kid-1' },
): string {
  const enc = (value: unknown) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  const signingInput = `${enc(header)}.${enc(payload)}`;
  if (header.alg === 'none') return `${signingInput}.sig`;
  const sig = sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey).toString('base64url');
  return `${signingInput}.${sig}`;
}

describe('readAuthConfig (MADISON_AUTH=oidc)', () => {
  const baseEnv = {
    MADISON_AUTH: 'oidc',
    IMOBOS_OIDC_ISSUER: `${ISSUER}/`,
    IMOBOS_OIDC_CLIENT_ID: 'imobos-ads',
    IMOBOS_OIDC_CLIENT_SECRET: 'super-secret-value',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
    BETTER_AUTH_URL: 'https://ads.imobos.win/',
    IMOBOS_OIDC_ALLOWED_EMAILS: ` ${ALLOWED_EMAIL.toUpperCase()} , @${STAFF_DOMAIN} `,
    IMOBOS_OIDC_ALLOWED_SUBS: ` ${ALLOWED_SUB} `,
  };

  it('parses trimmed OIDC settings without requiring Zernio OAuth credentials', () => {
    expect(readAuthConfig(baseEnv)).toEqual({
      mode: 'oidc',
      issuer: ISSUER,
      clientId: 'imobos-ads',
      clientSecret: 'super-secret-value',
      secret: 'x'.repeat(32),
      baseUrl: 'https://ads.imobos.win',
      allowedEmails: [ALLOWED_EMAIL, `@${STAFF_DOMAIN}`],
      allowedSubs: [ALLOWED_SUB],
    });
  });

  it('names missing OIDC fields without leaking secret values', () => {
    expect(() => readAuthConfig({ ...baseEnv, IMOBOS_OIDC_ISSUER: undefined, BETTER_AUTH_URL: 'not-a-url' })).toThrow(
      'Madison auth is not configured: check IMOBOS_OIDC_ISSUER, BETTER_AUTH_URL',
    );
    expect(() => readAuthConfig({ ...baseEnv, IMOBOS_OIDC_CLIENT_SECRET: '' })).not.toThrow('super-secret-value');
  });

  it('refuses MADISON_AUTH=oidc alongside MADISON_MODE=cloud', () => {
    expect(() => readAuthConfig({ ...baseEnv, MADISON_MODE: 'cloud' })).toThrow(
      'MADISON_MODE=cloud cannot have MADISON_AUTH=oidc',
    );
  });
});

describe('createServerAuth (Keycloak OIDC)', () => {
  it('redirects to Keycloak authorization endpoint with PKCE S256 and openid profile email scopes', async () => {
    const auth = createServerAuth(oidcConfig, db);
    const { authorizeUrl, callback, tokenRequests } = await oidcSignIn(auth, OIDC_USER);

    expect(`${authorizeUrl.origin}${authorizeUrl.pathname}`).toBe(`${ISSUER}/protocol/openid-connect/auth`);
    expect(authorizeUrl.searchParams.get('client_id')).toBe('imobos-ads');
    expect(authorizeUrl.searchParams.get('scope')).toBe('openid profile email');
    expect(authorizeUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorizeUrl.searchParams.get('code_challenge')).toBeTruthy();

    expect(callback.status).toBe(302);
    expect(landingOf(callback)).toEqual({ path: '/', error: null });
    expect(tokenRequests).toHaveLength(1);
    expect(tokenRequests[0]!.authorization).toBe(`Basic ${btoa('imobos-ads:oidc-test-secret')}`);
    expect(tokenRequests[0]!.body.get('code_verifier')).toBeTruthy();

    const session = await auth.api.getSession({ headers: new Headers({ Cookie: cookieHeader(callback) }) });
    expect(session?.user).toMatchObject({ email: ALLOWED_EMAIL, emailVerified: true, name: 'Ricardo' });
  });

  it('refuses unverified email, non-allowed email, wrong sub, and missing sub', async () => {
    const auth = createServerAuth(oidcConfig, db);

    const unverified = await oidcSignIn(auth, { ...OIDC_USER, email_verified: false });
    expect(landingOf(unverified.callback)).toEqual({ path: '/', error: 'email_not_verified' });

    const stranger = await oidcSignIn(auth, { ...OIDC_USER, email: 'stranger@outside.example' });
    expect(landingOf(stranger.callback).error).toBe('not_staff');

    const wrongSub = await oidcSignIn(auth, { ...OIDC_USER, sub: 'different-uuid' });
    expect(landingOf(wrongSub.callback).error).toBe('unable_to_get_user_info');

    const { sub: _sub, ...noSub } = OIDC_USER;
    const missingSub = await oidcSignIn(auth, noSub);
    expect(landingOf(missingSub.callback).error).toBe('unable_to_get_user_info');

    expect(await db.select().from(madisonAuthUsers)).toEqual([]);
    expect(await db.select().from(madisonAuthAccounts)).toEqual([]);
    expect(await db.select().from(madisonAuthSessions)).toEqual([]);
  });

  it('maps Keycloak profile safely', () => {
    expect(mapOidcProfile({ sub: '1', preferred_username: 'ricardo', email: 'R@EX.COM', email_verified: 'true' })).toEqual({
      email: 'r@ex.com',
      emailVerified: false,
      name: 'ricardo',
      image: undefined,
    });
  });
});

describe('verifyKeycloakLogoutToken and revokeSessionsByOidcSub', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'kid-1', use: 'sig', alg: 'RS256' };
  const jwksFetch = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === `${ISSUER}/protocol/openid-connect/certs`) {
      return Response.json({ keys: [jwk] });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  const nowSec = 1_798_600_000;
  const basePayload = {
    iss: ISSUER,
    aud: 'imobos-ads',
    sub: ALLOWED_SUB,
    iat: nowSec - 10,
    exp: nowSec + 120,
    jti: 'logout-1',
    sid: 'sid-1',
    events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
  };

  it('accepts a valid RS256 backchannel logout token and revokes active sessions', async () => {
    const token = makeJwt(basePayload, privateKey);
    const verified = await verifyKeycloakLogoutToken(token, oidcConfig, { fetchImpl: jwksFetch, now: () => nowSec });
    expect(verified).toEqual({ sub: ALLOWED_SUB, sid: 'sid-1' });

    const auth = createServerAuth(oidcConfig, db);
    const { callback } = await oidcSignIn(auth, OIDC_USER);
    expect(await db.select().from(madisonAuthSessions)).toHaveLength(1);
    const revoked = await revokeSessionsByOidcSub(db, ALLOWED_SUB);
    expect(revoked).toBe(1);
    expect(await db.select().from(madisonAuthSessions)).toEqual([]);
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: cookieHeader(callback) }) })).toBeNull();
  });

  it('rejects alg:none, bad signature, wrong issuer, wrong audience, nonce, and expired tokens', async () => {
    const { privateKey: otherKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const badCases = [
      makeJwt(basePayload, privateKey, { alg: 'none', typ: 'JWT', kid: 'kid-1' }),
      makeJwt(basePayload, otherKey),
      makeJwt({ ...basePayload, iss: 'https://evil.example/realms/imobos' }, privateKey),
      makeJwt({ ...basePayload, aud: 'other-client' }, privateKey),
      makeJwt({ ...basePayload, nonce: 'forbidden' }, privateKey),
      makeJwt({ ...basePayload, exp: nowSec - 1 }, privateKey),
      makeJwt({ ...basePayload, events: {} }, privateKey),
    ];
    for (const token of badCases) {
      await expect(verifyKeycloakLogoutToken(token, oidcConfig, { fetchImpl: jwksFetch, now: () => nowSec })).rejects.toThrow();
    }
  });
});
