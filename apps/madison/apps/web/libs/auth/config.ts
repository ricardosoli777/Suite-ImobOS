import { z } from 'zod';

import { type Caps, readCaps } from '@madison/core/limits/policy';
import { cloudMode } from '@madison/core/madison/install-mode';
import { hostedZernioClient } from '@madison/core/madison/zernio-login/hosted-client';

const envSchema = z.object({
  ZERNIO_URL: z.url().default('https://zernio.com'),
  ZERNIO_OAUTH_CLIENT_ID: z.string().min(1),
  ZERNIO_OAUTH_CLIENT_SECRET: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().optional(),
});

/** Log in with Zernio. */
export type ZernioAuthConfig = {
  mode?: undefined;
  zernioUrl: string;
  clientId: string;
  clientSecret: string;
  secret: string;
  baseUrl: string | undefined;
};

/** Server SSO via Keycloak OIDC (`MADISON_AUTH=oidc`, `server-auth.ts`). */
export type OidcAuthConfig = {
  mode: 'oidc';
  issuer: string;
  clientId: string;
  clientSecret: string;
  secret: string;
  baseUrl: string;
  allowedEmails: string[];
  allowedSubs: string[];
};

/** Local sign-in (`local-auth.ts`): one owner on their own computer, who signs in with the Zernio API key. No OAuth, no email. */
export type LocalAuthConfig = { mode: 'local'; secret: string };

/**
 * Who signs people in to a hosted Madison (`MADISON_SIGN_IN`): Google (the default), Google and Zernio side by side, or Zernio
 * alone. The last two need Madison's client at Zernio (`ZERNIO_LOGIN_CLIENT_ID`, `ZERNIO_LOGIN_CLIENT_SECRET`).
 */
export type CloudSignIn = 'google' | 'both' | 'zernio';

/**
 * A hosted Madison with many workspaces (`MADISON_MODE=cloud`, `cloud-auth.ts`): the sign-in with Google, Zernio or both, behind
 * Turnstile, with the abuse filter of the sign-up (`@madison/core/madison/cloud/sign-up`).
 */
export type CloudAuthConfig = {
  mode: 'cloud';
  signIn: CloudSignIn;
  /** Madison's client at Zernio. Never null when `signIn` names Zernio. */
  zernio: ReturnType<typeof hostedZernioClient>;
  secret: string;
  /** Required: the address Google and Zernio send people back to, and the one host that Turnstile's tokens may come from. */
  baseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  turnstileSecretKey: string;
  /** Public: the sign-in page gives it to the browser. */
  turnstileSiteKey: string;
  /** The install's caps (`MADISON_CAP_*`): the sign-up reads `signUpsPerDay`, and `infraUsdPerDayTotal` for the kill switch. */
  caps: Caps;
};

export type AuthConfig = ZernioAuthConfig | OidcAuthConfig | LocalAuthConfig | CloudAuthConfig;

type Env = Record<string, string | undefined>;

const localEnvSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
});

const oidcEnvSchema = z.object({
  IMOBOS_OIDC_ISSUER: z.url(),
  IMOBOS_OIDC_CLIENT_ID: z.string().trim().min(1),
  IMOBOS_OIDC_CLIENT_SECRET: z.string().trim().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

/** Comma-separated allow-list values, trimmed and without empties. */
export function parseEnvList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const cloudEnvSchema = z.object({
  GOOGLE_CLIENT_ID: z.string().trim().min(1),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
  TURNSTILE_SECRET_KEY: z.string().trim().min(1),
  TURNSTILE_SITE_KEY: z.string().trim().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

/** A hosted Madison with many workspaces has a sign-in of its own (`MADISON_MODE=cloud`, and only that exact word). */
export function isCloudAuth(env: Env = process.env): boolean {
  return cloudMode(env);
}

/** Only the exact word turns local sign-in on. Anything else is OIDC or Log in with Zernio. */
export function isLocalAuth(env: Env = process.env): boolean {
  return env.MADISON_AUTH === 'local';
}

/** Only the exact word turns Keycloak OIDC server SSO on (`MADISON_AUTH=oidc`). */
export function isOidcAuth(env: Env = process.env): boolean {
  return env.MADISON_AUTH === 'oidc';
}

function parseEnv<T>(schema: z.ZodType<T>, env: Env): T {
  const parsed = schema.safeParse(env);
  if (parsed.success) return parsed.data;
  const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Madison auth is not configured: check ${missing}`);
}

const SIGN_INS: readonly CloudSignIn[] = ['google', 'both', 'zernio'];

/**
 * The sign-in that the settings ask for. A word that is none of the three, or Zernio with no client, must not close the door for
 * everybody: Google then stays, and the log says why. The deploy refuses both cases before that (cloud-deploy.yml).
 */
function readSignIn(env: Env, zernio: CloudAuthConfig['zernio']): CloudSignIn {
  const asked = env.MADISON_SIGN_IN?.trim() || 'google';
  const signIn = SIGN_INS.find((one) => one === asked);
  if (signIn === 'google' || (signIn && zernio)) return signIn;
  console.error(
    signIn
      ? '[auth] MADISON_SIGN_IN names Zernio, but Madison’s client at Zernio is not set: people log in with Google'
      : '[auth] MADISON_SIGN_IN is not google, both or zernio: people log in with Google',
  );
  return 'google';
}

/** Who signs people in to a hosted Madison, for a page or a route that needs nothing else of the settings. */
export const cloudSignIn = (env: Env = process.env): CloudSignIn => readSignIn(env, hostedZernioClient(env));

function readCloudConfig(env: Env): CloudAuthConfig {
  // Two sign-ins at once would leave it to chance which one guards the app.
  if (isLocalAuth(env)) throw new Error('Madison auth is not configured: MADISON_MODE=cloud cannot have MADISON_AUTH=local');
  if (isOidcAuth(env)) throw new Error('Madison auth is not configured: MADISON_MODE=cloud cannot have MADISON_AUTH=oidc');
  const parsed = parseEnv(cloudEnvSchema, env);
  const zernio = hostedZernioClient(env);
  return {
    mode: 'cloud',
    signIn: readSignIn(env, zernio),
    zernio,
    secret: parsed.BETTER_AUTH_SECRET,
    baseUrl: parsed.BETTER_AUTH_URL,
    googleClientId: parsed.GOOGLE_CLIENT_ID,
    googleClientSecret: parsed.GOOGLE_CLIENT_SECRET,
    turnstileSecretKey: parsed.TURNSTILE_SECRET_KEY,
    turnstileSiteKey: parsed.TURNSTILE_SITE_KEY,
    caps: readCaps(env),
  };
}

export function readAuthConfig(env: Env = process.env): AuthConfig {
  if (isCloudAuth(env)) return readCloudConfig(env);
  if (isLocalAuth(env)) {
    const { BETTER_AUTH_SECRET } = parseEnv(localEnvSchema, env);
    return { mode: 'local', secret: BETTER_AUTH_SECRET };
  }
  if (isOidcAuth(env)) {
    const parsed = parseEnv(oidcEnvSchema, env);
    return {
      mode: 'oidc',
      issuer: parsed.IMOBOS_OIDC_ISSUER.replace(/\/+$/, ''),
      clientId: parsed.IMOBOS_OIDC_CLIENT_ID,
      clientSecret: parsed.IMOBOS_OIDC_CLIENT_SECRET,
      secret: parsed.BETTER_AUTH_SECRET,
      baseUrl: parsed.BETTER_AUTH_URL.replace(/\/+$/, ''),
      allowedEmails: parseEnvList(env.IMOBOS_OIDC_ALLOWED_EMAILS).map((email) => email.toLowerCase()),
      allowedSubs: parseEnvList(env.IMOBOS_OIDC_ALLOWED_SUBS),
    };
  }
  const { ZERNIO_URL, ZERNIO_OAUTH_CLIENT_ID, ZERNIO_OAUTH_CLIENT_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = parseEnv(envSchema, env);
  return {
    zernioUrl: ZERNIO_URL,
    clientId: ZERNIO_OAUTH_CLIENT_ID,
    clientSecret: ZERNIO_OAUTH_CLIENT_SECRET,
    secret: BETTER_AUTH_SECRET,
    baseUrl: BETTER_AUTH_URL,
  };
}
