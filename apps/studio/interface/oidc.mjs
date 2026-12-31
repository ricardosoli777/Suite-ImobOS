// imobOS Studio — Cliente OIDC Authorization Code + PKCE (S256) e sessões em SQLite.
// Zero dependências externas: usa exclusivamente node:crypto, node:sqlite e fetch nativo.
// Segurança fail-closed:
//   - Rejeita qualquer algoritmo JWT diferente de RS256 (bloqueia none, HS256, etc.).
//   - Verifica assinatura RS256 contra JWKS do issuer (cache TTL 300s + refresh por kid novo).
//   - Valida iss, aud (+ azp se aud for array com >1 item), exp, nbf, sub e nonce.
//   - Estados PKCE/state/nonce de uso único em SQLite (`studio_oidc_states`).
//   - Vínculo explícito (`iss`, `sub`) em `studio_oidc_identities`; nunca faz auto-link por e-mail.
//   - Sessões armazenadas apenas como hash SHA-256 (`studio_sessions`), com expiração absoluta e idle timeout.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PASTA_APP } from './janela.mjs';

const BACKCHANNEL_LOGOUT_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const CACHE_TTL_MS = 300_000;
const AUTH_STATE_TTL_MS = 600_000;
const SESSION_MAX_MS = 30 * 24 * 3600_000;
const SESSION_IDLE_MS = 72 * 3600_000;

export const SESSION_COOKIE = 'imobos_studio_session';
export const STATE_COOKIE = 'imobos_studio_oidc_state';

const SSO_ERROR_MESSAGES = {
  acesso_nao_vinculado: 'Sua conta imobOS ainda não está vinculada a este módulo.',
  estado_invalido: 'Sessão de login único expirada ou inválida. Tente novamente.',
  token_invalido: 'Não foi possível validar sua sessão no Keycloak. Tente novamente.',
  cancelado: 'Login único cancelado.',
  indisponivel: 'Serviço de login único (Keycloak) indisponível no momento.',
};

/** Lê segredo de `<NAME>_FILE` (Docker Swarm secrets) com fallback para `process.env[name]`. */
export function readEnvOrFile(name, fallback = '') {
  const filePath = String(process.env[`${name}_FILE`] || '').trim();
  if (filePath && fs.existsSync(filePath)) {
    try {
      return fs.readFileSync(filePath, 'utf8').trim();
    } catch {}
  }
  const raw = process.env[name];
  return raw !== undefined ? String(raw).trim() : fallback;
}

function b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64url');
}

function b64urlDecode(str) {
  if (typeof str !== 'string' || !str) throw new Error('Segmento Base64URL inválido');
  return Buffer.from(str, 'base64url');
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || ''), 'utf8').digest('hex');
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(cookieHeader) {
  const out = Object.create(null);
  const raw = String(cookieHeader || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try { out[key] = decodeURIComponent(val); } catch { out[key] = val; }
  }
  return out;
}

export function isHttpsRequest(req, publicOrigin = '') {
  const xfp = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (xfp) return xfp === 'https';
  return String(publicOrigin || '').toLowerCase().startsWith('https://');
}

export function formatCookie(name, value, { maxAge, path: cookiePath = '/', httpOnly = true, sameSite = 'Lax', secure = false } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath}`, `SameSite=${sameSite}`];
  if (maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function decodeJwtParts(token) {
  if (typeof token !== 'string') throw new Error('Token inválido');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) throw new Error('Formato JWT inválido');
  const header = JSON.parse(b64urlDecode(parts[0]).toString('utf8'));
  const payload = JSON.parse(b64urlDecode(parts[1]).toString('utf8'));
  if (!header || typeof header !== 'object' || Array.isArray(header)) throw new Error('Cabeçalho JWT inválido');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Payload JWT inválido');
  const signature = b64urlDecode(parts[2]);
  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'ascii');
  return { header, payload, signature, signingInput };
}

function validateAudience(payload, expectedClientId) {
  const aud = payload.aud;
  if (typeof aud === 'string') {
    if (aud !== expectedClientId) throw new Error('Claim aud inválida');
    return;
  }
  if (Array.isArray(aud) && aud.length > 0 && aud.every((a) => typeof a === 'string')) {
    if (!aud.includes(expectedClientId)) throw new Error('Claim aud não contém o client_id');
    if (aud.length > 1 && payload.azp !== expectedClientId) throw new Error('Claim azp inválida');
    return;
  }
  throw new Error('Claim aud ausente ou inválida');
}

function validateTimeClaims(payload, clockSkewSec, nowSec = Date.now() / 1000) {
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new Error('Claim exp ausente');
  }
  if (nowSec > payload.exp + clockSkewSec) {
    throw new Error('Token expirado');
  }
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf)) {
      throw new Error('Claim nbf inválida');
    }
    if (nowSec + clockSkewSec < payload.nbf) {
      throw new Error('Token ainda não é válido');
    }
  }
}

export function verifyRs256JwtSync(
  token,
  {
    expectedIssuer,
    expectedClientId,
    expectedNonce = null,
    jwksByKid,
    clockSkewSec = 30,
    nowSec = Date.now() / 1000,
  },
) {
  const { header, payload, signature, signingInput } = decodeJwtParts(token);
  if (header.alg !== 'RS256') throw new Error('Algoritmo JWT não permitido');
  const kid = String(header.kid || '');
  const jwk = jwksByKid?.get(kid) || (!kid ? jwksByKid?.get('') : null) || null;
  if (!jwk) throw new Error('Chave JWK não encontrada para kid');
  if (jwk.kty !== 'RSA' || (jwk.use && jwk.use !== 'sig')) throw new Error('JWK inválido para assinatura');

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!ok) throw new Error('Assinatura RS256 inválida');

  const iss = String(payload.iss || '').replace(/\/+$/, '');
  const expIss = String(expectedIssuer || '').replace(/\/+$/, '');
  if (!iss || iss !== expIss) throw new Error('Claim iss inválida');
  validateAudience(payload, expectedClientId);
  validateTimeClaims(payload, clockSkewSec, nowSec);

  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Claim sub ausente');
  }
  if (expectedNonce !== null && expectedNonce !== undefined) {
    if (typeof payload.nonce !== 'string' || !timingSafeEqualStr(payload.nonce, expectedNonce)) {
      throw new Error('Claim nonce inválida');
    }
  }
  return payload;
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderLoginGateHtml(errorCode = '') {
  const msg = errorCode ? (SSO_ERROR_MESSAGES[errorCode] || 'Falha ao validar login único. Tente novamente.') : '';
  const errorBlock = msg
    ? `<div class="err" role="alert">${escapeHtml(msg)}</div>`
    : '';
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Editor de Conteúdo — imobOS</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
  :root {
    --bg: #17120f;
    --surface: #211c19;
    --border: #3d342f;
    --text: #faf7f5;
    --muted: #b8afa8;
    --primary: #ff9a63;
    --on-primary: #17120f;
    --danger-bg: rgba(239, 68, 68, 0.14);
    --danger-border: rgba(239, 68, 68, 0.42);
    --danger-text: #fca5a5;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body {
    background:
      radial-gradient(ellipse 68% 40% at 50% -10%, rgba(255, 154, 99, 0.14), transparent 70%),
      radial-gradient(circle at 1px 1px, rgba(61, 52, 47, 0.35) 1px, transparent 0),
      var(--bg);
    background-size: 100% 100%, 28px 28px;
    color: var(--text);
    font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    display: grid;
    place-items: center;
    padding: 24px;
  }
  .card {
    width: 100%;
    max-width: 420px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 36px 32px;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.48);
    text-align: center;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--primary);
    background: rgba(255, 154, 99, 0.12);
    border: 1px solid rgba(255, 154, 99, 0.3);
    border-radius: 999px;
    padding: 5px 12px;
    margin-bottom: 18px;
  }
  h1 { margin: 0 0 8px; font-size: 24px; letter-spacing: -0.02em; }
  p { margin: 0 0 24px; font-size: 14px; line-height: 1.55; color: var(--muted); }
  .btn {
    display: inline-flex;
    width: 100%;
    justify-content: center;
    align-items: center;
    gap: 8px;
    background: var(--primary);
    color: var(--on-primary);
    font-weight: 700;
    font-size: 14px;
    text-decoration: none;
    padding: 13px 18px;
    border-radius: 10px;
    transition: transform 0.15s ease, opacity 0.15s ease;
  }
  .btn:hover { opacity: 0.94; transform: translateY(-1px); }
  .err {
    margin-top: 16px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--danger-bg);
    border: 1px solid var(--danger-border);
    color: var(--danger-text);
    font-size: 13px;
    line-height: 1.45;
  }
  .foot {
    margin-top: 22px;
    font-size: 12px;
    color: var(--muted);
    opacity: 0.8;
  }
</style>
</head>
<body>
  <main class="card">
    <div class="badge">imobOS · Conteúdo</div>
    <h1>Editor de Conteúdo</h1>
    <p>Acesse o Studio com a sua conta única da suíte imobOS para editar vídeos, carrosséis, roteiros e thumbnails.</p>
    <a class="btn" href="/auth/oidc/login">🔐 Entrar com imobOS (SSO)</a>
    ${errorBlock}
    <div class="foot">Autenticação protegida por Keycloak (PKCE S256)</div>
  </main>
</body>
</html>`;
}

const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS studio_oidc_states (
  state TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  expires_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS studio_oidc_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  iss TEXT NOT NULL,
  sub TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  email TEXT DEFAULT '',
  name TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE(iss, sub)
);
CREATE TABLE IF NOT EXISTS studio_sessions (
  token_hash TEXT PRIMARY KEY,
  iss TEXT NOT NULL,
  sub TEXT NOT NULL,
  email TEXT DEFAULT '',
  name TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'admin',
  created_at REAL NOT NULL,
  last_seen REAL NOT NULL,
  expires_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_sessions_identity ON studio_sessions(iss, sub);
`;

export function criarOidc({
  dbPath = process.env.STUDIO_AUTH_DB || path.join(PASTA_APP, 'auth', 'studio-auth.db'),
  getConfig = null,
  fetchImpl = globalThis.fetch,
} = {}) {
  let db = null;
  const discoveryCache = new Map();
  const jwksCache = new Map();

  function getOidcConfig() {
    if (getConfig) return getConfig();
    const enabledRaw = String(process.env.OIDC_ENABLED || '').trim().toLowerCase();
    const enabled = ['1', 'true', 'yes', 'on'].includes(enabledRaw);
    const issuer = String(process.env.OIDC_ISSUER || '').trim().replace(/\/+$/, '');
    const internalIssuer = String(process.env.OIDC_INTERNAL_ISSUER || '').trim().replace(/\/+$/, '') || issuer;
    const clientId = String(process.env.OIDC_CLIENT_ID || '').trim();
    const clientSecret = readEnvOrFile('OIDC_CLIENT_SECRET', '');
    const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
    const postLogoutUri = String(process.env.OIDC_POST_LOGOUT_REDIRECT_URI || '').trim();
    const parsedSkew = Number.parseInt(process.env.OIDC_CLOCK_SKEW_SECONDS || '30', 10);
    const clockSkewSec = Number.isFinite(parsedSkew) ? Math.max(0, Math.min(300, parsedSkew)) : 30;
    return {
      enabled,
      issuer,
      internalIssuer,
      clientId,
      clientSecret,
      redirectUri,
      postLogoutUri,
      clockSkewSec,
    };
  }

  function isConfigured() {
    const cfg = getOidcConfig();
    return Boolean(cfg.enabled && cfg.issuer && cfg.clientId && cfg.clientSecret && cfg.redirectUri);
  }

  function getDb() {
    if (db) return db;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(AUTH_SCHEMA);
    return db;
  }

  function clearCaches() {
    discoveryCache.clear();
    jwksCache.clear();
  }

  async function fetchDiscovery(forceRefresh = false) {
    const cfg = getOidcConfig();
    const base = cfg.internalIssuer || cfg.issuer;
    if (!base) throw new Error('OIDC_ISSUER não configurado');
    const now = Date.now();
    const cached = discoveryCache.get(base);
    if (cached && !forceRefresh && now - cached.at < CACHE_TTL_MS) return cached.doc;
    const resp = await fetchImpl(`${base}/.well-known/openid-configuration`);
    if (!resp.ok) throw new Error(`Falha ao consultar OIDC discovery (HTTP ${resp.status})`);
    const doc = await resp.json();
    if (!doc?.authorization_endpoint || !doc?.token_endpoint || !doc?.jwks_uri) {
      throw new Error('Documento OIDC discovery incompleto');
    }
    discoveryCache.set(base, { at: now, doc });
    return doc;
  }

  async function fetchJwks(jwksUri, forceRefresh = false) {
    const now = Date.now();
    const cached = jwksCache.get(jwksUri);
    if (cached && !forceRefresh && now - cached.at < CACHE_TTL_MS) return cached.keys;
    const resp = await fetchImpl(jwksUri);
    if (!resp.ok) throw new Error(`Falha ao consultar JWKS (HTTP ${resp.status})`);
    const data = await resp.json();
    if (!Array.isArray(data?.keys)) throw new Error('JWKS inválido');
    const keys = new Map();
    for (const k of data.keys) {
      if (k && k.kty === 'RSA' && k.n && k.e) {
        const kid = String(k.kid || '');
        if (kid) keys.set(kid, k);
        else if (!keys.has('')) keys.set('', k);
      }
    }
    jwksCache.set(jwksUri, { at: now, keys });
    return keys;
  }

  async function verifyJwtWithJwks(token, { expectedNonce = null, nowSec = Date.now() / 1000 } = {}) {
    const cfg = getOidcConfig();
    const { header } = decodeJwtParts(token);
    const kid = String(header.kid || '');
    const discovery = await fetchDiscovery(false);
    let keys = await fetchJwks(String(discovery.jwks_uri), false);
    if (!keys.has(kid) && !(kid === '' && keys.has(''))) {
      keys = await fetchJwks(String(discovery.jwks_uri), true);
    }
    return verifyRs256JwtSync(token, {
      expectedIssuer: cfg.issuer,
      expectedClientId: cfg.clientId,
      expectedNonce,
      jwksByKid: keys,
      clockSkewSec: cfg.clockSkewSec,
      nowSec,
    });
  }

  async function createAuthRequest() {
    if (!isConfigured()) throw new Error('OIDC não configurado');
    const cfg = getOidcConfig();
    const discovery = await fetchDiscovery();
    const state = b64urlEncode(crypto.randomBytes(32));
    const nonce = b64urlEncode(crypto.randomBytes(32));
    const codeVerifier = b64urlEncode(crypto.randomBytes(48));
    const codeChallenge = b64urlEncode(crypto.createHash('sha256').update(codeVerifier, 'ascii').digest());
    const now = Date.now();
    const conn = getDb();
    conn.prepare('DELETE FROM studio_oidc_states WHERE expires_at < ?').run(now);
    conn.prepare('INSERT INTO studio_oidc_states (state, nonce, code_verifier, expires_at) VALUES (?, ?, ?, ?)')
      .run(state, nonce, codeVerifier, now + AUTH_STATE_TTL_MS);

    const authUrl = new URL(String(discovery.authorization_endpoint));
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid profile email');
    authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('nonce', nonce);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    return { authUrl: authUrl.toString(), state, nonce };
  }

  function consumeAuthState(state) {
    if (!state) return null;
    const now = Date.now();
    const conn = getDb();
    const row = conn.prepare('SELECT state, nonce, code_verifier, expires_at FROM studio_oidc_states WHERE state = ?').get(state);
    conn.prepare('DELETE FROM studio_oidc_states WHERE state = ? OR expires_at < ?').run(state, now);
    if (!row || Number(row.expires_at) < now) return null;
    return { state: row.state, nonce: row.nonce, codeVerifier: row.code_verifier, expiresAt: Number(row.expires_at) };
  }

  async function exchangeCodeForTokens(code, codeVerifier) {
    const cfg = getOidcConfig();
    const discovery = await fetchDiscovery();
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: cfg.redirectUri,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code_verifier: codeVerifier,
    });
    const resp = await fetchImpl(String(discovery.token_endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
    });
    if (!resp.ok) throw new Error(`Troca de código OIDC recusada (HTTP ${resp.status})`);
    const data = await resp.json();
    if (!data?.id_token) throw new Error('Resposta OIDC sem id_token');
    return data;
  }

  async function verifyIdToken(idToken, expectedNonce, nowSec = Date.now() / 1000) {
    return verifyJwtWithJwks(idToken, { expectedNonce, nowSec });
  }

  async function verifyLogoutToken(logoutToken, nowSec = Date.now() / 1000) {
    const claims = await verifyJwtWithJwks(logoutToken, { expectedNonce: null, nowSec });
    if ('nonce' in claims) throw new Error('logout_token não pode conter nonce');
    if (!claims.events || typeof claims.events !== 'object' || !(BACKCHANNEL_LOGOUT_EVENT in claims.events)) {
      throw new Error('logout_token sem evento backchannel-logout');
    }
    return { iss: String(claims.iss).replace(/\/+$/, ''), sub: String(claims.sub) };
  }

  function resolveIdentity(iss, sub) {
    const normIss = String(iss || '').replace(/\/+$/, '');
    if (!normIss || !sub) return null;
    const row = getDb()
      .prepare('SELECT id, iss, sub, role, email, name, active FROM studio_oidc_identities WHERE iss = ? AND sub = ? AND active = 1')
      .get(normIss, String(sub));
    return row ? { ...row } : null;
  }

  function bindIdentity({ iss, sub, role = 'admin', email = '', name = '' }) {
    const normIss = String(iss || '').replace(/\/+$/, '');
    if (!normIss || !sub) throw new Error('iss e sub são obrigatórios');
    getDb().prepare(`
      INSERT INTO studio_oidc_identities (iss, sub, role, email, name, active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(iss, sub) DO UPDATE SET
        role = excluded.role,
        email = excluded.email,
        name = excluded.name,
        active = 1
    `).run(normIss, String(sub), String(role || 'admin'), String(email || ''), String(name || ''), new Date().toISOString());
  }

  function createSession(identity) {
    const token = b64urlEncode(crypto.randomBytes(32));
    const tokenHash = sha256Hex(token);
    const now = Date.now();
    const expiresAt = now + SESSION_MAX_MS;
    getDb().prepare(`
      INSERT INTO studio_sessions (token_hash, iss, sub, email, name, role, created_at, last_seen, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      tokenHash,
      String(identity.iss).replace(/\/+$/, ''),
      String(identity.sub),
      String(identity.email || ''),
      String(identity.name || ''),
      String(identity.role || 'admin'),
      now,
      now,
      expiresAt,
    );
    return { token, expiresAt };
  }

  function getSession(token) {
    if (!token) return null;
    const tokenHash = sha256Hex(token);
    const conn = getDb();
    const row = conn.prepare('SELECT token_hash, iss, sub, email, name, role, created_at, last_seen, expires_at FROM studio_sessions WHERE token_hash = ?').get(tokenHash);
    if (!row) return null;
    const now = Date.now();
    if (now > Number(row.expires_at) || now - Number(row.last_seen) > SESSION_IDLE_MS) {
      conn.prepare('DELETE FROM studio_sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    try {
      conn.prepare('UPDATE studio_sessions SET last_seen = ? WHERE token_hash = ?').run(now, tokenHash);
    } catch {}
    return { iss: row.iss, sub: row.sub, email: row.email, name: row.name, role: row.role, expiresAt: Number(row.expires_at) };
  }

  function getSessionFromRequest(req) {
    const cookies = parseCookies(req?.headers?.cookie);
    const token = cookies[SESSION_COOKIE] || '';
    return token ? getSession(token) : null;
  }

  function destroySessionToken(token) {
    if (!token) return;
    getDb().prepare('DELETE FROM studio_sessions WHERE token_hash = ?').run(sha256Hex(token));
  }

  function destroySessionsByIdentity(iss, sub) {
    const normIss = String(iss || '').replace(/\/+$/, '');
    if (!normIss || !sub) return 0;
    const res = getDb().prepare('DELETE FROM studio_sessions WHERE iss = ? AND sub = ?').run(normIss, String(sub));
    return Number(res.changes || 0);
  }

  function close() {
    if (db) { db.close(); db = null; }
  }

  return {
    getOidcConfig,
    isConfigured,
    clearCaches,
    fetchDiscovery,
    fetchJwks,
    createAuthRequest,
    consumeAuthState,
    exchangeCodeForTokens,
    verifyIdToken,
    verifyLogoutToken,
    resolveIdentity,
    bindIdentity,
    createSession,
    getSession,
    getSessionFromRequest,
    destroySessionToken,
    destroySessionsByIdentity,
    close,
  };
}
