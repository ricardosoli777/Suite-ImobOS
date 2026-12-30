import { constants, createPublicKey, verify } from 'node:crypto';

import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { and, eq, inArray, notInArray, or, type SQL } from 'drizzle-orm';

import { type Database, madisonAuthAccounts, madisonAuthSessions, madisonAuthUsers } from '@madison/core/db';
import { onAllowList } from '@madison/core/madison/allowed-emails';
import { companyConfig } from '@madison/core/madison/company-config';

import type { OidcAuthConfig } from './config';
import { sharedAuthOptions } from './madison-auth';
import { NOT_STAFF } from './sign-in-errors';

export const IMOBOS_PROVIDER_ID = 'imobos';
const OIDC_SCOPES = ['openid', 'profile', 'email'];
const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const JWKS_TTL_MS = 5 * 60 * 1000;
const CLOCK_SKEW_SECONDS = 300;

const REFUSAL_NOT_AUTHORIZED = 'Esta conta não está autorizada neste imobOS · Anúncios.';

type JwksEntry = {
  kty: string;
  kid?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
  crv?: string;
  x?: string;
  y?: string;
};
type JwksCache = { issuer: string; expiresAt: number; keys: JwksEntry[] };
let jwksCache: JwksCache | null = null;

/** Maps Keycloak OIDC userinfo claims to a better-auth user. Only a literal `true` counts as verified. */
export function mapOidcProfile(profile: Record<string, unknown>) {
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  const name = typeof profile.name === 'string' ? profile.name.trim() : '';
  const preferredUsername = typeof profile.preferred_username === 'string' ? profile.preferred_username.trim() : '';
  return {
    email: email || undefined,
    emailVerified: profile.email_verified === true,
    name: name || preferredUsername || email || 'imobOS user',
    image: typeof profile.picture === 'string' ? profile.picture : undefined,
  };
}

const oidcSubject = (profile: Record<string, unknown>): string => (typeof profile.sub === 'string' ? profile.sub.trim() : '');

/** Clears `emailVerified` on the linked `imobos` user if Keycloak stopped asserting it. */
async function clearEmailVerified(db: Database, { accountId, email }: { accountId: string; email: string }): Promise<void> {
  const usersWith = (accounts: SQL | undefined) =>
    db.select({ userId: madisonAuthAccounts.userId }).from(madisonAuthAccounts).where(accounts);
  const fromImobos = eq(madisonAuthAccounts.providerId, IMOBOS_PROVIDER_ID);
  await db
    .update(madisonAuthUsers)
    .set({ emailVerified: false })
    .where(
      or(
        inArray(madisonAuthUsers.id, usersWith(and(fromImobos, eq(madisonAuthAccounts.accountId, accountId)))),
        and(eq(madisonAuthUsers.email, email), notInArray(madisonAuthUsers.id, usersWith(fromImobos))),
      ),
    );
}

async function assertAllowedSub(db: Database, userId: string, allowedSubs: ReadonlySet<string>): Promise<void> {
  if (allowedSubs.size === 0) return;
  const rows = await db
    .select({ accountId: madisonAuthAccounts.accountId })
    .from(madisonAuthAccounts)
    .where(and(eq(madisonAuthAccounts.userId, userId), eq(madisonAuthAccounts.providerId, IMOBOS_PROVIDER_ID)));
  if (!rows.some((row) => allowedSubs.has(row.accountId))) {
    throw new APIError('FORBIDDEN', { code: NOT_STAFF, message: REFUSAL_NOT_AUTHORIZED });
  }
}

/**
 * Server SSO mode (`MADISON_AUTH=oidc`): confidential client with PKCE S256 against Keycloak (`auth.imobos.win`).
 * Enforces verified email, deny-by-default email allow-list (company + env), and optional strict `sub` allow-list.
 * Sessions live in Postgres with host-only `HttpOnly; SameSite=Lax` cookies (`Secure` when `baseUrl` is HTTPS).
 */
export function createServerAuth(config: OidcAuthConfig, db: Database) {
  const issuer = config.issuer.replace(/\/+$/, '');
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const baseOrigin = new URL(baseUrl).origin;
  const isHttps = new URL(baseUrl).protocol === 'https:';
  const allowed = onAllowList([...(companyConfig().allowedEmails ?? []), ...config.allowedEmails]);
  const allowedSubs = new Set(config.allowedSubs);
  const shared = sharedAuthOptions({ secret: config.secret, db, allowed });
  const sharedSessionBefore = shared.databaseHooks.session.create.before;

  return betterAuth({
    ...shared,
    baseURL: baseUrl,
    trustedOrigins: [baseOrigin],
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      },
    },
    databaseHooks: {
      ...shared.databaseHooks,
      account: {
        create: {
          before: async (account) => {
            if (allowedSubs.size > 0 && account.providerId === IMOBOS_PROVIDER_ID && !allowedSubs.has(account.accountId)) {
              throw new APIError('FORBIDDEN', { code: NOT_STAFF, message: REFUSAL_NOT_AUTHORIZED });
            }
            return { data: account };
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            await assertAllowedSub(db, session.userId, allowedSubs);
            return sharedSessionBefore(session, context);
          },
        },
      },
    },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: IMOBOS_PROVIDER_ID,
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            authorizationUrl: `${issuer}/protocol/openid-connect/auth`,
            tokenUrl: `${issuer}/protocol/openid-connect/token`,
            userInfoUrl: `${issuer}/protocol/openid-connect/userinfo`,
            scopes: OIDC_SCOPES,
            pkce: true,
            authentication: 'basic',
            overrideUserInfo: true,
            accountSubject: ({ profile }) => oidcSubject(profile),
            mapProfileToUser: async (profile) => {
              const sub = oidcSubject(profile);
              if (!sub) {
                throw new APIError('FORBIDDEN', { code: NOT_STAFF, message: REFUSAL_NOT_AUTHORIZED });
              }
              if (allowedSubs.size > 0 && !allowedSubs.has(sub)) {
                throw new APIError('FORBIDDEN', { code: NOT_STAFF, message: REFUSAL_NOT_AUTHORIZED });
              }
              const user = mapOidcProfile(profile);
              if (user.email && !user.emailVerified) {
                await clearEmailVerified(db, { accountId: sub, email: user.email });
              }
              return user;
            },
          },
        ],
      }),
      nextCookies(),
    ],
  });
}

function decodeBase64Url(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

function parseJsonObject(bytes: Buffer, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(bytes.toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`invalid ${label}`);
  }
  return parsed as Record<string, unknown>;
}

const ALGORITHM_MAP: Record<string, { digest: string; pss?: boolean; ec?: boolean }> = {
  RS256: { digest: 'RSA-SHA256' },
  RS384: { digest: 'RSA-SHA384' },
  RS512: { digest: 'RSA-SHA512' },
  PS256: { digest: 'sha256', pss: true },
  ES256: { digest: 'sha256', ec: true },
  ES384: { digest: 'sha384', ec: true },
  ES512: { digest: 'sha512', ec: true },
};

async function fetchJwks(issuer: string, fetchImpl: typeof fetch, forceRefresh: boolean): Promise<JwksEntry[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.issuer === issuer && jwksCache.expiresAt > now) {
    return jwksCache.keys;
  }
  const response = await fetchImpl(`${issuer}/protocol/openid-connect/certs`, {
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`jwks fetch failed (${response.status})`);
  const payload = (await response.json()) as { keys?: unknown };
  if (!Array.isArray(payload.keys)) throw new Error('invalid jwks payload');
  const keys = payload.keys.filter((k): k is JwksEntry => Boolean(k && typeof k === 'object' && typeof (k as { kty?: unknown }).kty === 'string'));
  jwksCache = { issuer, expiresAt: now + JWKS_TTL_MS, keys };
  return keys;
}

/** Clears the cached JWKS (for unit tests). */
export function resetOidcJwksCache(): void {
  jwksCache = null;
}

function selectJwk(keys: readonly JwksEntry[], kid: string | undefined, alg: string): JwksEntry | null {
  const candidates = keys.filter((key) => {
    if (key.use && key.use !== 'sig') return false;
    if (kid && key.kid !== kid) return false;
    if (key.alg && key.alg !== alg) return false;
    return true;
  });
  return candidates[0] ?? null;
}

/**
 * Verifies an OIDC Back-Channel Logout 1.0 JWT from Keycloak using Node's native crypto module.
 * Rejects `alg: none`, symmetric algorithms, unknown signatures, wrong issuer/audience, present `nonce`, or missing event claim.
 */
export async function verifyKeycloakLogoutToken(
  logoutToken: string,
  config: Pick<OidcAuthConfig, 'issuer' | 'clientId'>,
  { fetchImpl = fetch, now = () => Math.floor(Date.now() / 1000) }: { fetchImpl?: typeof fetch; now?: () => number } = {},
): Promise<{ sub: string; sid?: string }> {
  const parts = logoutToken.trim().split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    throw new Error('malformed logout_token');
  }
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];
  const header = parseJsonObject(decodeBase64Url(rawHeader), 'jwt header');
  const alg = typeof header.alg === 'string' ? header.alg : '';
  const spec = Object.hasOwn(ALGORITHM_MAP, alg) ? ALGORITHM_MAP[alg] : undefined;
  if (!spec) throw new Error('unsupported logout_token algorithm');

  const issuer = config.issuer.replace(/\/+$/, '');
  const kid = typeof header.kid === 'string' ? header.kid : undefined;
  let keys = await fetchJwks(issuer, fetchImpl, false);
  let jwk = selectJwk(keys, kid, alg);
  if (!jwk) {
    keys = await fetchJwks(issuer, fetchImpl, true);
    jwk = selectJwk(keys, kid, alg);
  }
  if (!jwk) throw new Error('matching jwk not found');

  const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${rawHeader}.${rawPayload}`, 'utf8');
  const signature = decodeBase64Url(rawSignature);
  const valid = spec.pss
    ? verify(spec.digest, signingInput, { key: publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }, signature)
    : spec.ec
      ? verify(spec.digest, signingInput, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature)
      : verify(spec.digest, signingInput, publicKey, signature);
  if (!valid) throw new Error('invalid logout_token signature');

  const payload = parseJsonObject(decodeBase64Url(rawPayload), 'jwt payload');
  if (payload.iss !== issuer) throw new Error('invalid logout_token issuer');
  const aud = payload.aud;
  const audMatches = aud === config.clientId || (Array.isArray(aud) && aud.includes(config.clientId));
  if (!audMatches) throw new Error('invalid logout_token audience');
  if (payload.nonce !== undefined) throw new Error('logout_token must not contain nonce');
  const events = payload.events;
  if (!events || typeof events !== 'object' || Array.isArray(events)) {
    throw new Error('missing logout_token events');
  }
  const backchannelEvent = (events as Record<string, unknown>)[BACKCHANNEL_EVENT];
  if (!backchannelEvent || typeof backchannelEvent !== 'object' || Array.isArray(backchannelEvent)) {
    throw new Error('missing backchannel-logout event');
  }
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!sub) throw new Error('missing logout_token sub');

  const nowSec = now();
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error('invalid logout_token iat');
  }
  if (payload.exp !== undefined && (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec)) {
    throw new Error('logout_token expired');
  }
  const sid = typeof payload.sid === 'string' && payload.sid.trim() ? payload.sid.trim() : undefined;
  return { sub, ...(sid ? { sid } : {}) };
}

/** Deletes every Madison session belonging to the Keycloak account identified by `sub`. */
export async function revokeSessionsByOidcSub(db: Database, sub: string): Promise<number> {
  const accounts = await db
    .select({ userId: madisonAuthAccounts.userId })
    .from(madisonAuthAccounts)
    .where(and(eq(madisonAuthAccounts.providerId, IMOBOS_PROVIDER_ID), eq(madisonAuthAccounts.accountId, sub)));
  const userIds = [...new Set(accounts.map((row) => row.userId))];
  if (userIds.length === 0) return 0;
  const deleted = await db
    .delete(madisonAuthSessions)
    .where(inArray(madisonAuthSessions.userId, userIds))
    .returning({ id: madisonAuthSessions.id });
  return deleted.length;
}
