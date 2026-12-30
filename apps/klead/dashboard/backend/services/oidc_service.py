"""
Serviço OIDC / Keycloak para o KLEAD (MP-019 / MP-021).

Implementa:
- Descoberta OIDC e cache JWKS com falha fechada (TTL máx. 300s).
- Authorization Code + PKCE S256 com state/nonce em uso único (PostgreSQL ou memória).
- Verificação criptográfica estrita (RS256, ES256, PS256; alg=none/HS256 bloqueados).
- Vínculo explícito (iss, sub) -> user_email (deny-by-default; proibido auto-link por e-mail).
- Validação de backchannel logout_token (RFC/OIDC Back-Channel Logout 1.0).
- Assinatura HMAC de cookies host-only para proteção CSRF (state).

Usa apenas stdlib + requests + PyJWT + cryptography (zero novas dependências).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import secrets
import threading
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import jwt
import requests

from services import pg_pool

logger = logging.getLogger("klead.oidc")

STATE_COOKIE_NAME = "klead_oidc_state"
PENDING_2FA_COOKIE_NAME = "klead_oidc_2fa"
STATE_TTL_SECONDS = 300
JWKS_CACHE_TTL_SECONDS = 300
CLOCK_SKEW_SECONDS = 30
ALLOWED_ALGS = ("RS256", "ES256", "PS256")
BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout"

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS oidc_identities (
    issuer text NOT NULL,
    subject varchar(255) NOT NULL,
    user_email varchar(255) NOT NULL,
    verified boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS oidc_identities_email_idx
    ON oidc_identities (lower(user_email));

CREATE TABLE IF NOT EXISTS oidc_auth_states (
    state varchar(128) PRIMARY KEY,
    nonce varchar(128) NOT NULL,
    code_verifier varchar(255) NOT NULL,
    expires_at timestamptz NOT NULL
);
"""

_lock = threading.Lock()
_mem_bindings: dict[tuple[str, str], dict[str, Any]] = {}
_mem_states: dict[str, dict[str, Any]] = {}
_discovery_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_jwks_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_schema_ensured = False


class OidcError(Exception):
    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code


def _truthy(val: str) -> bool:
    return (val or "").strip().lower() in ("1", "true", "yes", "on")


def get_oidc_config() -> dict[str, Any]:
    enabled = _truthy(os.getenv("OIDC_ENABLED", ""))
    issuer = (os.getenv("OIDC_ISSUER", "") or "").strip().rstrip("/")
    client_id = (os.getenv("OIDC_CLIENT_ID", "") or "").strip()
    secret_file = (os.getenv("OIDC_CLIENT_SECRET_FILE", "") or "").strip()
    client_secret = ""
    if secret_file:
        try:
            client_secret = Path(secret_file).read_text(encoding="utf-8").strip()
        except Exception:
            client_secret = ""
    if not client_secret:
        client_secret = (os.getenv("OIDC_CLIENT_SECRET", "") or "").strip()
    redirect_uri = (os.getenv("OIDC_REDIRECT_URI", "") or "").strip()
    post_logout_redirect_uri = (os.getenv("OIDC_POST_LOGOUT_REDIRECT_URI", "") or "").strip()
    return {
        "enabled": enabled,
        "issuer": issuer,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "post_logout_redirect_uri": post_logout_redirect_uri,
    }


def _valid_redirect_uri(uri: str) -> bool:
    if not uri or "*" in uri:
        return False
    parsed = urllib.parse.urlparse(uri)
    if parsed.scheme == "https" and parsed.netloc:
        return True
    # Permite HTTP exclusivamente se COOKIE_SECURE=false explícito (dev/teste local)
    cookie_secure = os.getenv("COOKIE_SECURE", "true").strip().lower() not in ("0", "false", "no", "off")
    if not cookie_secure and parsed.scheme == "http" and parsed.netloc:
        return True
    return False


def is_oidc_enabled() -> bool:
    cfg = get_oidc_config()
    if not cfg["enabled"]:
        return False
    if not (cfg["issuer"] and cfg["client_id"] and cfg["client_secret"] and cfg["redirect_uri"]):
        return False
    if "*" in cfg["issuer"] or not _valid_redirect_uri(cfg["redirect_uri"]):
        return False
    return True


def _pg_settings() -> dict[str, Any]:
    host = os.getenv("INST_PG_HOST") or os.getenv("EVO_PG_HOST", "")
    port = int(os.getenv("INST_PG_PORT") or os.getenv("EVO_PG_PORT", "5432"))
    user = os.getenv("INST_PG_USER") or os.getenv("EVO_PG_USER", "postgres")
    password = os.getenv("INST_PG_PASSWORD") or os.getenv("EVO_PG_PASSWORD", "")
    dbname = os.getenv("INST_PG_DB") or "klead"
    return {"host": host, "port": port, "user": user, "password": password, "dbname": dbname}


def _pg_configured() -> bool:
    cfg = _pg_settings()
    return bool(cfg["host"] and cfg["password"] and cfg["dbname"])


def _ensure_schema() -> bool:
    global _schema_ensured
    if _schema_ensured or not _pg_configured():
        return _schema_ensured
    try:
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(_SCHEMA_SQL)
            conn.commit()
            cur.close()
        finally:
            conn.close()
        _schema_ensured = True
        return True
    except Exception as exc:
        logger.warning(f"[OIDC] Falha ao garantir schema Postgres: {type(exc).__name__}")
        return False


def reset_memory_state() -> None:
    """Auxiliar para testes unitários isolados."""
    global _schema_ensured
    with _lock:
        _mem_bindings.clear()
        _mem_states.clear()
        _discovery_cache.clear()
        _jwks_cache.clear()
        _schema_ensured = False


def _cookie_hmac_key() -> bytes:
    raw = (os.getenv("OIDC_COOKIE_SECRET", "") or "").strip()
    if not raw:
        raw = (os.getenv("DASHBOARD_SECRET", "") or "").strip()
    if not raw:
        raise OidcError("missing_cookie_secret", "Chave de assinatura do cookie OIDC ausente.")
    return hmac.new(raw.encode("utf-8"), b"imobos-klead-oidc-state-v1", hashlib.sha256).digest()


def sign_state_cookie(state: str) -> str:
    sig = hmac.new(_cookie_hmac_key(), state.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{state}.{sig_b64}"


def verify_state_cookie(cookie_val: str, expected_state: str) -> bool:
    if not cookie_val or not expected_state or "." not in cookie_val:
        return False
    cookie_state, cookie_sig = cookie_val.rsplit(".", 1)
    if not hmac.compare_digest(cookie_state, expected_state):
        return False
    expected_full = sign_state_cookie(expected_state)
    _, expected_sig = expected_full.rsplit(".", 1)
    return hmac.compare_digest(cookie_sig, expected_sig)


def bind_identity(issuer: str, subject: str, user_email: str, verified: bool = True) -> dict[str, Any]:
    iss = (issuer or "").strip().rstrip("/")
    sub = (subject or "").strip()
    email = (user_email or "").strip().lower()
    if not iss or not sub or not email:
        raise ValueError("issuer, subject e user_email são obrigatórios.")
    now_iso = datetime.now(timezone.utc).isoformat()
    record = {
        "issuer": iss,
        "subject": sub,
        "user_email": email,
        "verified": bool(verified),
        "updated_at": now_iso,
    }
    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(
                """
                INSERT INTO oidc_identities (issuer, subject, user_email, verified, updated_at)
                VALUES (%s, %s, %s, %s, now())
                ON CONFLICT (issuer, subject) DO UPDATE SET
                    user_email = EXCLUDED.user_email,
                    verified = EXCLUDED.verified,
                    updated_at = now()
                """,
                (iss, sub, email, bool(verified)),
            )
            conn.commit()
            cur.close()
        finally:
            conn.close()
    else:
        with _lock:
            _mem_bindings[(iss, sub)] = record
    return record


def unbind_identity(issuer: str, subject: str) -> bool:
    iss = (issuer or "").strip().rstrip("/")
    sub = (subject or "").strip()
    if not iss or not sub:
        return False
    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(
                "DELETE FROM oidc_identities WHERE issuer = %s AND subject = %s",
                (iss, sub),
            )
            deleted = cur.rowcount > 0
            conn.commit()
            cur.close()
            return deleted
        finally:
            conn.close()
    with _lock:
        return _mem_bindings.pop((iss, sub), None) is not None


def resolve_bound_email(issuer: str, subject: str) -> str | None:
    """Resolve exclusivamente por (iss, sub) verificado — proibido auto-link por e-mail."""
    iss = (issuer or "").strip().rstrip("/")
    sub = (subject or "").strip()
    if not iss or not sub:
        return None
    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(
                "SELECT user_email FROM oidc_identities WHERE issuer = %s AND subject = %s AND verified = true",
                (iss, sub),
            )
            row = cur.fetchone()
            cur.close()
            return str(row[0]).strip().lower() if row and row[0] else None
        finally:
            conn.close()
    with _lock:
        rec = _mem_bindings.get((iss, sub))
        if rec and rec.get("verified"):
            return str(rec["user_email"]).strip().lower()
        return None


def list_bindings() -> list[dict[str, Any]]:
    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(
                "SELECT issuer, subject, user_email, verified, created_at, updated_at "
                "FROM oidc_identities ORDER BY updated_at DESC"
            )
            rows = cur.fetchall()
            cur.close()
            return [
                {
                    "issuer": r[0],
                    "subject": r[1],
                    "user_email": r[2],
                    "verified": bool(r[3]),
                    "created_at": r[4].isoformat() if r[4] else "",
                    "updated_at": r[5].isoformat() if r[5] else "",
                }
                for r in rows
            ]
        finally:
            conn.close()
    with _lock:
        return [dict(v) for v in _mem_bindings.values()]


def _pkce_challenge_s256(code_verifier: str) -> str:
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def create_auth_state() -> tuple[str, str, str, str]:
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier = secrets.token_urlsafe(48)
    code_challenge = _pkce_challenge_s256(code_verifier)
    expires_ts = time.time() + STATE_TTL_SECONDS

    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute("DELETE FROM oidc_auth_states WHERE expires_at <= now()")
            cur.execute(
                """
                INSERT INTO oidc_auth_states (state, nonce, code_verifier, expires_at)
                VALUES (%s, %s, %s, now() + (%s || ' seconds')::interval)
                """,
                (state, nonce, code_verifier, str(STATE_TTL_SECONDS)),
            )
            conn.commit()
            cur.close()
        finally:
            conn.close()
    else:
        now = time.time()
        with _lock:
            expired = [k for k, v in _mem_states.items() if v["expires_ts"] <= now]
            for k in expired:
                _mem_states.pop(k, None)
            _mem_states[state] = {
                "nonce": nonce,
                "code_verifier": code_verifier,
                "expires_ts": expires_ts,
            }

    return state, nonce, code_verifier, code_challenge


def consume_auth_state(state: str) -> dict[str, str] | None:
    clean_state = (state or "").strip()
    if not clean_state:
        return None
    if _ensure_schema():
        conn = pg_pool.get_connection(_pg_settings())
        try:
            cur = conn.cursor()
            cur.execute(
                """
                DELETE FROM oidc_auth_states
                WHERE state = %s AND expires_at > now()
                RETURNING nonce, code_verifier
                """,
                (clean_state,),
            )
            row = cur.fetchone()
            conn.commit()
            cur.close()
            if not row:
                return None
            return {"nonce": str(row[0]), "code_verifier": str(row[1])}
        finally:
            conn.close()
    now = time.time()
    with _lock:
        rec = _mem_states.pop(clean_state, None)
        if not rec or rec["expires_ts"] <= now:
            return None
        return {"nonce": rec["nonce"], "code_verifier": rec["code_verifier"]}


def get_discovery(issuer: str) -> dict[str, Any]:
    clean_issuer = (issuer or "").strip().rstrip("/")
    now = time.time()
    with _lock:
        cached = _discovery_cache.get(clean_issuer)
        if cached and (now - cached[0]) < JWKS_CACHE_TTL_SECONDS:
            return cached[1]
    try:
        resp = requests.get(
            f"{clean_issuer}/.well-known/openid-configuration",
            headers={"Accept": "application/json"},
            timeout=8,
        )
        if resp.status_code != 200:
            raise OidcError("discovery_failed", f"HTTP {resp.status_code}")
        doc = resp.json()
    except OidcError:
        raise
    except Exception as exc:
        logger.warning(f"[OIDC] Falha na descoberta OIDC: {type(exc).__name__}")
        raise OidcError("discovery_failed")

    if not isinstance(doc, dict):
        raise OidcError("discovery_failed")
    if str(doc.get("issuer") or "").strip().rstrip("/") != clean_issuer:
        raise OidcError("issuer_mismatch")
    for field in ("authorization_endpoint", "token_endpoint", "jwks_uri"):
        if not doc.get(field):
            raise OidcError("discovery_incomplete", field)

    with _lock:
        _discovery_cache[clean_issuer] = (now, doc)
    return doc


def get_jwks(jwks_uri: str, force_refresh: bool = False) -> dict[str, Any]:
    now = time.time()
    if not force_refresh:
        with _lock:
            cached = _jwks_cache.get(jwks_uri)
            if cached and (now - cached[0]) < JWKS_CACHE_TTL_SECONDS:
                return cached[1]
    try:
        resp = requests.get(jwks_uri, headers={"Accept": "application/json"}, timeout=8)
        if resp.status_code != 200:
            raise OidcError("jwks_failed", f"HTTP {resp.status_code}")
        jwks = resp.json()
    except OidcError:
        raise
    except Exception as exc:
        logger.warning(f"[OIDC] Falha ao carregar JWKS: {type(exc).__name__}")
        raise OidcError("jwks_failed")

    if not isinstance(jwks, dict) or not isinstance(jwks.get("keys"), list):
        raise OidcError("jwks_invalid")

    with _lock:
        _jwks_cache[jwks_uri] = (now, jwks)
    return jwks


def _find_jwk(jwks: dict[str, Any], kid: str) -> dict[str, Any] | None:
    keys = jwks.get("keys") or []
    for key in keys:
        if not isinstance(key, dict):
            continue
        if kid and str(key.get("kid") or "") == kid:
            return key
    if not kid and len(keys) == 1 and isinstance(keys[0], dict):
        return keys[0]
    return None


def verify_jwt_with_jwks(
    token: str,
    issuer: str,
    audience: str,
    *,
    jwks_uri: str = "",
    expected_nonce: str | None = None,
    is_logout_token: bool = False,
) -> dict[str, Any]:
    if not token:
        raise OidcError("missing_token")
    try:
        header = jwt.get_unverified_header(token)
    except Exception:
        raise OidcError("invalid_token_header")

    alg = str(header.get("alg") or "")
    if alg not in ALLOWED_ALGS:
        raise OidcError("disallowed_algorithm", alg)

    if not jwks_uri:
        disc = get_discovery(issuer)
        jwks_uri = str(disc["jwks_uri"])

    kid = str(header.get("kid") or "")
    jwks = get_jwks(jwks_uri, force_refresh=False)
    jwk_dict = _find_jwk(jwks, kid)
    if jwk_dict is None:
        jwks = get_jwks(jwks_uri, force_refresh=True)
        jwk_dict = _find_jwk(jwks, kid)
    if jwk_dict is None:
        raise OidcError("unknown_signing_key")

    try:
        public_key = jwt.PyJWK.from_dict(jwk_dict).key
        required_claims = ["iss", "sub", "iat"]
        if not is_logout_token:
            required_claims.append("exp")
        claims = jwt.decode(
            token,
            public_key,
            algorithms=list(ALLOWED_ALGS),
            audience=audience,
            issuer=issuer,
            leeway=CLOCK_SKEW_SECONDS,
            options={"require": required_claims},
        )
    except OidcError:
        raise
    except Exception as exc:
        logger.warning(f"[OIDC] Falha ao validar assinatura/claims JWT: {type(exc).__name__}")
        raise OidcError("invalid_token")

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        raise OidcError("missing_subject")

    if is_logout_token:
        if "nonce" in claims:
            raise OidcError("logout_token_has_nonce")
        events = claims.get("events")
        if not isinstance(events, dict) or BACKCHANNEL_LOGOUT_EVENT not in events:
            raise OidcError("missing_logout_event")
    else:
        if expected_nonce is not None:
            token_nonce = str(claims.get("nonce") or "")
            if not token_nonce or not hmac.compare_digest(token_nonce, expected_nonce):
                raise OidcError("nonce_mismatch")

    return claims


def build_authorization_url() -> tuple[str, str]:
    if not is_oidc_enabled():
        raise OidcError("oidc_disabled")
    cfg = get_oidc_config()
    disc = get_discovery(cfg["issuer"])
    state, nonce, _verifier, challenge = create_auth_state()
    params = {
        "response_type": "code",
        "client_id": cfg["client_id"],
        "redirect_uri": cfg["redirect_uri"],
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    sep = "&" if "?" in disc["authorization_endpoint"] else "?"
    auth_url = f"{disc['authorization_endpoint']}{sep}{urllib.parse.urlencode(params)}"
    return auth_url, sign_state_cookie(state)


def exchange_code_for_claims(code: str, state: str, state_cookie: str) -> dict[str, Any]:
    if not is_oidc_enabled():
        raise OidcError("oidc_disabled")
    if not verify_state_cookie(state_cookie, state):
        raise OidcError("invalid_state")
    saved = consume_auth_state(state)
    if not saved:
        raise OidcError("invalid_state")

    cfg = get_oidc_config()
    disc = get_discovery(cfg["issuer"])

    try:
        token_resp = requests.post(
            disc["token_endpoint"],
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": cfg["redirect_uri"],
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
                "code_verifier": saved["code_verifier"],
            },
            headers={"Accept": "application/json"},
            timeout=10,
        )
        if token_resp.status_code != 200:
            raise OidcError("token_exchange_failed", f"HTTP {token_resp.status_code}")
        token_body = token_resp.json()
    except OidcError:
        raise
    except Exception as exc:
        logger.warning(f"[OIDC] Erro na troca de código: {type(exc).__name__}")
        raise OidcError("token_exchange_failed")

    id_token = str((token_body or {}).get("id_token") or "")
    if not id_token:
        raise OidcError("missing_id_token")

    return verify_jwt_with_jwks(
        id_token,
        cfg["issuer"],
        cfg["client_id"],
        jwks_uri=str(disc["jwks_uri"]),
        expected_nonce=saved["nonce"],
        is_logout_token=False,
    )


def verify_backchannel_logout_token(logout_token: str) -> dict[str, Any]:
    if not is_oidc_enabled():
        raise OidcError("oidc_disabled")
    cfg = get_oidc_config()
    disc = get_discovery(cfg["issuer"])
    return verify_jwt_with_jwks(
        logout_token,
        cfg["issuer"],
        cfg["client_id"],
        jwks_uri=str(disc["jwks_uri"]),
        is_logout_token=True,
    )
