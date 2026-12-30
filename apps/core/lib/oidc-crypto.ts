import {
  constants,
  createHash,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify,
  type JsonWebKey,
} from "node:crypto";

export type OidcDiscovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
};

export type JwkItem = JsonWebKey & { kid?: string; use?: string; alg?: string };

export type VerifiedOidcClaims = {
  iss: string;
  sub: string;
  aud: string | string[];
  exp?: number;
  iat?: number;
  nbf?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  events?: Record<string, unknown>;
};

export const ALLOWED_ALGS: ReadonlySet<string> = new Set(["RS256", "ES256", "PS256"]);
export const CACHE_TTL_MS = 300_000;
export const CLOCK_SKEW_SECONDS = 30;
export const BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";

let discoveryCache: { issuer: string; value: OidcDiscovery; expiresAt: number } | null = null;
let jwksCache: { uri: string; keys: JwkItem[]; expiresAt: number } | null = null;

export function clearOidcCaches(): void {
  discoveryCache = null;
  jwksCache = null;
}

export function generatePkcePair(providedVerifier?: string): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = providedVerifier || randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function parseCookies(cookieHeader: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export async function getOidcDiscovery(
  issuerInput: string,
  forceRefresh = false,
): Promise<OidcDiscovery> {
  const issuer = issuerInput.trim().replace(/\/+$/, "");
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
  if (
    !doc.issuer ||
    doc.issuer.replace(/\/+$/, "") !== issuer ||
    !doc.authorization_endpoint ||
    !doc.token_endpoint ||
    !doc.jwks_uri
  ) {
    throw new Error("Documento OIDC discovery inválido ou emissor divergente");
  }
  const value: OidcDiscovery = {
    issuer: doc.issuer.replace(/\/+$/, ""),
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

export async function verifyOidcJwt(
  token: string,
  options: {
    expectedIssuer: string;
    expectedAudience: string;
    expectedNonce?: string;
    isLogoutToken?: boolean;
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
      {
        key: publicKey,
        padding: constants.RSA_PKCS1_PSS_PADDING,
        saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
      },
      signature,
    );
  } else if (header.alg === "ES256") {
    sigOk = verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature);
  }
  if (!sigOk) throw new Error("Assinatura do token OIDC inválida");

  const claims = decodeBase64UrlJson<VerifiedOidcClaims>(payloadB64);
  const expectedIss = options.expectedIssuer.trim().replace(/\/+$/, "");
  if (!claims.iss || claims.iss.replace(/\/+$/, "") !== expectedIss) {
    throw new Error("Emissor OIDC divergente");
  }
  const audList = Array.isArray(claims.aud)
    ? claims.aud
    : typeof claims.aud === "string"
      ? [claims.aud]
      : [];
  if (!audList.includes(options.expectedAudience)) {
    throw new Error("Audience OIDC inválida");
  }
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  if (!options.isLogoutToken) {
    if (typeof claims.exp !== "number" || claims.exp + CLOCK_SKEW_SECONDS < nowSec) {
      throw new Error("Token OIDC expirado");
    }
  } else if (typeof claims.exp === "number" && claims.exp + CLOCK_SKEW_SECONDS < nowSec) {
    throw new Error("Logout token expirado");
  }
  if (typeof claims.nbf === "number" && claims.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    throw new Error("Token OIDC ainda não é válido");
  }
  if (typeof claims.sub !== "string" || !claims.sub.trim()) {
    throw new Error("Claim sub ausente no token OIDC");
  }
  if (options.isLogoutToken) {
    if ("nonce" in claims) {
      throw new Error("Logout token não pode conter nonce");
    }
    if (!claims.events || typeof claims.events !== "object" || !(BACKCHANNEL_LOGOUT_EVENT in claims.events)) {
      throw new Error("Evento backchannel-logout ausente");
    }
  } else if (options.expectedNonce !== undefined) {
    const got = Buffer.from(String(claims.nonce ?? ""));
    const want = Buffer.from(options.expectedNonce);
    if (got.length !== want.length || !timingSafeEqual(got, want)) {
      throw new Error("Nonce OIDC inválido");
    }
  }
  return claims;
}
