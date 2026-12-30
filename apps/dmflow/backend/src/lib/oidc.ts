import { constants, createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import type { JsonWebKey } from "node:crypto";
import { env } from "../env";

export type OidcDiscovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
};

type JwkItem = JsonWebKey & { kid?: string; use?: string; alg?: string };

const ALLOWED_ALGS = new Set(["RS256", "ES256", "PS256"]);
const CACHE_TTL_MS = 300_000; // MP-019: cache máximo de 300s
const CLOCK_SKEW_SECONDS = 30; // MP-019: tolerância de relógio de 30s

let discoveryCache: { issuer: string; value: OidcDiscovery; expiresAt: number } | null = null;
let jwksCache: { uri: string; keys: JwkItem[]; expiresAt: number } | null = null;

export function clearOidcCaches(): void {
  discoveryCache = null;
  jwksCache = null;
}

export function isOidcConfigured(): boolean {
  return Boolean(
    env.OIDC_ISSUER.trim() &&
    env.OIDC_CLIENT_ID.trim() &&
    env.OIDC_CLIENT_SECRET.trim() &&
    env.OIDC_REDIRECT_URI.trim(),
  );
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function signCookieValue(value: string, secret: string): string {
  const mac = createHmac("sha256", secret).update(`dmflow:oidc-cookie:v1:${value}`).digest("base64url");
  return `${value}.${mac}`;
}

export function verifyCookieValue(signed: string | undefined, secret: string): string | null {
  if (!signed || signed.length > 512) return null;
  const idx = signed.lastIndexOf(".");
  if (idx <= 0) return null;
  const value = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  if (!value || !sig) return null;
  const expected = createHmac("sha256", secret).update(`dmflow:oidc-cookie:v1:${value}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return value;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export async function getOidcDiscovery(forceRefresh = false): Promise<OidcDiscovery> {
  const issuer = env.OIDC_ISSUER.trim().replace(/\/$/, "");
  if (!issuer) throw new Error("OIDC_ISSUER não configurado");
  const now = Date.now();
  if (!forceRefresh && discoveryCache && discoveryCache.issuer === issuer && discoveryCache.expiresAt > now) {
    return discoveryCache.value;
  }
  const resp = await fetch(`${issuer}/.well-known/openid-configuration`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) throw new Error(`OIDC discovery falhou (HTTP ${resp.status})`);
  const doc = (await resp.json()) as Partial<OidcDiscovery>;
  if (!doc.issuer || doc.issuer.replace(/\/$/, "") !== issuer || !doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) {
    throw new Error("Documento OIDC discovery inválido ou emissor divergente");
  }
  const value: OidcDiscovery = {
    issuer: doc.issuer.replace(/\/$/, ""),
    authorization_endpoint: doc.authorization_endpoint,
    token_endpoint: doc.token_endpoint,
    jwks_uri: doc.jwks_uri,
    end_session_endpoint: doc.end_session_endpoint,
  };
  discoveryCache = { issuer, value, expiresAt: now + CACHE_TTL_MS };
  return value;
}

export async function getJwks(jwksUri: string, forceRefresh = false): Promise<JwkItem[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.uri === jwksUri && jwksCache.expiresAt > now) {
    return jwksCache.keys;
  }
  const resp = await fetch(jwksUri, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) throw new Error(`Falha ao buscar JWKS (HTTP ${resp.status})`);
  const body = (await resp.json()) as { keys?: JwkItem[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("JWKS vazio ou inválido");
  }
  jwksCache = { uri: jwksUri, keys: body.keys, expiresAt: now + CACHE_TTL_MS };
  return body.keys;
}

function decodeBase64UrlJson<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as T;
}

export type VerifiedOidcClaims = {
  iss: string;
  sub: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  nbf?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  events?: Record<string, unknown>;
};

export async function verifyOidcJwt(
  token: string,
  options: {
    expectedIssuer: string;
    expectedAudience: string;
    expectedNonce?: string;
    jwksUri?: string;
    staticKeys?: JwkItem[];
    nowSec?: number;
  },
): Promise<VerifiedOidcClaims> {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("JWT OIDC malformado");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string; typ?: string }>(headerB64);
  if (!header.alg || header.alg.toLowerCase() === "none" || !ALLOWED_ALGS.has(header.alg)) {
    throw new Error(`Algoritmo JWT OIDC não permitido: ${header.alg ?? "ausente"}`);
  }

  const pickKey = (keys: JwkItem[]): JwkItem | undefined =>
    keys.find((k) => (!k.use || k.use === "sig") && (!header.kid || k.kid === header.kid));

  let jwk: JwkItem | undefined;
  if (options.staticKeys) {
    jwk = pickKey(options.staticKeys);
  } else {
    if (!options.jwksUri) throw new Error("jwksUri obrigatório para verificação OIDC");
    jwk = pickKey(await getJwks(options.jwksUri, false));
    if (!jwk) {
      jwk = pickKey(await getJwks(options.jwksUri, true));
    }
  }
  if (!jwk) throw new Error("Chave JWKS correspondente não encontrada");

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = Buffer.from(sigB64, "base64url");

  let sigOk = false;
  if (header.alg === "RS256") {
    sigOk = verify("sha256", signingInput, publicKey, signature);
  } else if (header.alg === "PS256") {
    sigOk = verify(
      "sha256",
      signingInput,
      { key: publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST },
      signature,
    );
  } else if (header.alg === "ES256") {
    sigOk = verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature);
  }
  if (!sigOk) throw new Error("Assinatura do token OIDC inválida");

  const claims = decodeBase64UrlJson<VerifiedOidcClaims>(payloadB64);
  const expectedIss = options.expectedIssuer.trim().replace(/\/$/, "");
  if (!claims.iss || claims.iss.replace(/\/$/, "") !== expectedIss) {
    throw new Error("Emissor OIDC divergente");
  }
  const audList = Array.isArray(claims.aud) ? claims.aud : typeof claims.aud === "string" ? [claims.aud] : [];
  if (!audList.includes(options.expectedAudience)) {
    throw new Error("Audience OIDC inválida");
  }
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp + CLOCK_SKEW_SECONDS < nowSec) {
    throw new Error("Token OIDC expirado");
  }
  if (typeof claims.nbf === "number" && claims.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    throw new Error("Token OIDC ainda não é válido");
  }
  if (typeof claims.sub !== "string" || !claims.sub.trim()) {
    throw new Error("Claim sub ausente no token OIDC");
  }
  if (options.expectedNonce !== undefined) {
    const got = Buffer.from(String(claims.nonce ?? ""));
    const want = Buffer.from(options.expectedNonce);
    if (got.length !== want.length || !timingSafeEqual(got, want)) {
      throw new Error("Nonce OIDC inválido");
    }
  }
  return claims;
}
