"""
Cliente OIDC Authorization Code + PKCE (S256) com verificação RS256 pura
em Python 3.11 (stdlib + httpx + aiosqlite), sem novas dependências pip.

Segurança fail-closed:
- Rejeita qualquer algoritmo diferente de RS256 (bloqueia none / HS256 / etc.).
- Valida assinatura PKCS#1 v1.5 + SHA-256 contra JWKS do issuer (com refresh em kid novo).
- Valida iss, aud (+ azp se aud tiver múltiplos valores), exp, nbf, sub e nonce.
- Estado/nonce/code_verifier de uso único persistidos em SQLite (`oidc_auth_states`).
- Vínculo explícito (`iss`, `sub`) em `oidc_identities`; nunca faz auto-link por e-mail.
- Suporte a Backchannel Logout Token (RFC / OIDC Back-Channel Logout 1.0).
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import time
from typing import Any
from urllib.parse import urlencode

import aiosqlite
import httpx

from models import DB_PATH, read_env_or_file

# Prefixo DER ASN.1 DigestInfo para SHA-256 (RFC 8017 seção 9.2)
_ASN1_SHA256_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")
_BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout"
_CACHE_TTL_SECONDS = 300.0
_AUTH_STATE_TTL_SECONDS = 600.0

_discovery_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_jwks_cache: dict[str, tuple[float, dict[str, dict[str, Any]]]] = {}


class OidcError(ValueError):
    """Erro de configuração, protocolo ou validação criptográfica OIDC."""


def get_oidc_config() -> dict[str, Any]:
    enabled_raw = os.getenv("OIDC_ENABLED", "").strip().lower()
    enabled = enabled_raw in ("1", "true", "yes", "on")
    issuer = os.getenv("OIDC_ISSUER", "").strip().rstrip("/")
    internal_issuer = os.getenv("OIDC_INTERNAL_ISSUER", "").strip().rstrip("/") or issuer
    client_id = os.getenv("OIDC_CLIENT_ID", "").strip()
    client_secret = read_env_or_file("OIDC_CLIENT_SECRET", "")
    redirect_uri = os.getenv("OIDC_REDIRECT_URI", "").strip()
    post_logout_uri = os.getenv("OIDC_POST_LOGOUT_REDIRECT_URI", "").strip()
    try:
        clock_skew = max(0, min(300, int(os.getenv("OIDC_CLOCK_SKEW_SECONDS", "30"))))
    except ValueError:
        clock_skew = 30
    return {
        "enabled": enabled,
        "issuer": issuer,
        "internal_issuer": internal_issuer,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "post_logout_uri": post_logout_uri,
        "clock_skew": clock_skew,
    }


def is_oidc_configured() -> bool:
    cfg = get_oidc_config()
    return bool(
        cfg["enabled"]
        and cfg["issuer"]
        and cfg["client_id"]
        and cfg["client_secret"]
        and cfg["redirect_uri"]
    )


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    if not isinstance(data, str) or not data:
        raise OidcError("Segmento Base64URL inválido")
    pad = "=" * ((4 - len(data) % 4) % 4)
    try:
        return base64.urlsafe_b64decode(data + pad)
    except Exception as exc:
        raise OidcError("Falha ao decodificar Base64URL") from exc


def clear_caches() -> None:
    _discovery_cache.clear()
    _jwks_cache.clear()


async def fetch_discovery(force_refresh: bool = False) -> dict[str, Any]:
    cfg = get_oidc_config()
    base = cfg["internal_issuer"]
    if not base:
        raise OidcError("OIDC_ISSUER não configurado")
    now = time.monotonic()
    cached = _discovery_cache.get(base)
    if cached and not force_refresh and now - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]
    url = f"{base}/.well-known/openid-configuration"
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        doc = resp.json()
    if not isinstance(doc, dict) or not doc.get("authorization_endpoint") or not doc.get("token_endpoint") or not doc.get("jwks_uri"):
        raise OidcError("Documento OIDC discovery incompleto")
    _discovery_cache[base] = (now, doc)
    return doc


async def fetch_jwks(jwks_uri: str, force_refresh: bool = False) -> dict[str, dict[str, Any]]:
    now = time.monotonic()
    cached = _jwks_cache.get(jwks_uri)
    if cached and not force_refresh and now - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(jwks_uri)
        resp.raise_for_status()
        data = resp.json()
    keys = data.get("keys") if isinstance(data, dict) else None
    if not isinstance(keys, list):
        raise OidcError("JWKS inválido")
    by_kid: dict[str, dict[str, Any]] = {}
    for key in keys:
        if isinstance(key, dict) and key.get("kty") == "RSA" and key.get("n") and key.get("e"):
            kid = str(key.get("kid") or "")
            if kid:
                by_kid[kid] = key
            elif "" not in by_kid:
                by_kid[""] = key
    _jwks_cache[jwks_uri] = (now, by_kid)
    return by_kid


def _verify_rs256_signature(signing_input: bytes, signature: bytes, jwk: dict[str, Any]) -> bool:
    if jwk.get("kty") != "RSA":
        return False
    use = jwk.get("use")
    if use and use != "sig":
        return False
    n_bytes = _b64url_decode(str(jwk["n"]))
    e_bytes = _b64url_decode(str(jwk["e"]))
    n = int.from_bytes(n_bytes, "big")
    e = int.from_bytes(e_bytes, "big")
    k = (n.bit_length() + 7) // 8
    if k < 128 or e < 3 or (e % 2 == 0) or len(signature) != k:
        return False
    s_int = int.from_bytes(signature, "big")
    if s_int >= n:
        return False
    em = pow(s_int, e, n).to_bytes(k, "big")
    t = _ASN1_SHA256_PREFIX + hashlib.sha256(signing_input).digest()
    ps_len = k - len(t) - 3
    if ps_len < 8:
        return False
    expected = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t
    return secrets.compare_digest(em, expected)


def _decode_jwt_parts(token: str) -> tuple[dict[str, Any], dict[str, Any], bytes, bytes]:
    if not isinstance(token, str):
        raise OidcError("Token inválido")
    parts = token.split(".")
    if len(parts) != 3 or not all(parts):
        raise OidcError("Formato JWT inválido")
    try:
        header = json.loads(_b64url_decode(parts[0]).decode("utf-8"))
        payload = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
    except OidcError:
        raise
    except Exception as exc:
        raise OidcError("Cabeçalho/payload JWT inválido") from exc
    if not isinstance(header, dict) or not isinstance(payload, dict):
        raise OidcError("Estrutura JWT inválida")
    signature = _b64url_decode(parts[2])
    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    return header, payload, signature, signing_input


def _validate_audience(payload: dict[str, Any], client_id: str) -> None:
    aud = payload.get("aud")
    if isinstance(aud, str):
        if aud != client_id:
            raise OidcError("Claim aud inválida")
        return
    if isinstance(aud, list) and aud and all(isinstance(a, str) for a in aud):
        if client_id not in aud:
            raise OidcError("Claim aud não contém o client_id")
        if len(aud) > 1 and payload.get("azp") != client_id:
            raise OidcError("Claim azp inválida para audiência múltipla")
        return
    raise OidcError("Claim aud ausente ou inválida")


def _validate_time_claims(payload: dict[str, Any], clock_skew: int, now: float | None = None) -> None:
    current = time.time() if now is None else now
    exp = payload.get("exp")
    if not isinstance(exp, (int, float)):
        raise OidcError("Claim exp ausente")
    if current > float(exp) + clock_skew:
        raise OidcError("Token expirado")
    nbf = payload.get("nbf")
    if nbf is not None:
        if not isinstance(nbf, (int, float)):
            raise OidcError("Claim nbf inválida")
        if current + clock_skew < float(nbf):
            raise OidcError("Token ainda não é válido")


async def verify_rs256_jwt(
    token: str,
    *,
    expected_issuer: str,
    expected_client_id: str,
    expected_nonce: str | None = None,
    jwks_uri: str | None = None,
    jwks_by_kid: dict[str, dict[str, Any]] | None = None,
    clock_skew: int = 30,
    now: float | None = None,
) -> dict[str, Any]:
    """Verifica assinatura RS256 e claims obrigatórias de um JWT OIDC."""
    header, payload, signature, signing_input = _decode_jwt_parts(token)
    if header.get("alg") != "RS256":
        raise OidcError("Algoritmo JWT não permitido")
    kid = str(header.get("kid") or "")

    jwk: dict[str, Any] | None = None
    if jwks_by_kid is not None:
        jwk = jwks_by_kid.get(kid) or (jwks_by_kid.get("") if not kid else None)
    else:
        if not jwks_uri:
            discovery = await fetch_discovery()
            jwks_uri = str(discovery["jwks_uri"])
        keys = await fetch_jwks(jwks_uri, force_refresh=False)
        jwk = keys.get(kid) or (keys.get("") if not kid else None)
        if jwk is None:
            keys = await fetch_jwks(jwks_uri, force_refresh=True)
            jwk = keys.get(kid) or (keys.get("") if not kid else None)

    if jwk is None:
        raise OidcError("Chave JWK não encontrada para kid")
    if not _verify_rs256_signature(signing_input, signature, jwk):
        raise OidcError("Assinatura RS256 inválida")

    iss = str(payload.get("iss") or "").rstrip("/")
    if not iss or iss != expected_issuer.rstrip("/"):
        raise OidcError("Claim iss inválida")
    _validate_audience(payload, expected_client_id)
    _validate_time_claims(payload, clock_skew=clock_skew, now=now)

    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise OidcError("Claim sub ausente")

    if expected_nonce is not None:
        nonce = payload.get("nonce")
        if not isinstance(nonce, str) or not secrets.compare_digest(nonce, expected_nonce):
            raise OidcError("Claim nonce inválida")

    return payload


async def create_auth_request() -> tuple[str, str]:
    """Gera URL de autorização PKCE S256 e persiste estado de uso único."""
    if not is_oidc_configured():
        raise OidcError("OIDC não configurado")
    cfg = get_oidc_config()
    discovery = await fetch_discovery()

    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier = secrets.token_urlsafe(48)
    code_challenge = _b64url_encode(hashlib.sha256(code_verifier.encode("ascii")).digest())
    expires_at = time.time() + _AUTH_STATE_TTL_SECONDS

    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM oidc_auth_states WHERE expires_at < ?", (time.time(),))
        await db.execute(
            "INSERT INTO oidc_auth_states (state, nonce, code_verifier, expires_at) VALUES (?, ?, ?, ?)",
            (state, nonce, code_verifier, expires_at),
        )
        await db.commit()

    params = {
        "client_id": cfg["client_id"],
        "response_type": "code",
        "scope": "openid profile email",
        "redirect_uri": cfg["redirect_uri"],
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    auth_endpoint = str(discovery["authorization_endpoint"])
    sep = "&" if "?" in auth_endpoint else "?"
    return f"{auth_endpoint}{sep}{urlencode(params)}", state


async def consume_auth_state(state: str) -> dict[str, Any] | None:
    """Consome atomicamente um estado OIDC (uso único + expiração)."""
    if not state:
        return None
    now = time.time()
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute(
            "SELECT state, nonce, code_verifier, expires_at FROM oidc_auth_states WHERE state = ?",
            (state,),
        ) as cur:
            row = await cur.fetchone()
        await db.execute("DELETE FROM oidc_auth_states WHERE state = ? OR expires_at < ?", (state, now))
        await db.commit()
    if not row:
        return None
    if float(row["expires_at"]) < now:
        return None
    return dict(row)


async def exchange_code_for_tokens(code: str, code_verifier: str) -> dict[str, Any]:
    cfg = get_oidc_config()
    discovery = await fetch_discovery()
    token_endpoint = str(discovery["token_endpoint"])
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            token_endpoint,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": cfg["redirect_uri"],
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
                "code_verifier": code_verifier,
            },
            headers={"Accept": "application/json"},
        )
    if resp.status_code >= 400:
        raise OidcError(f"Troca de código OIDC recusada (HTTP {resp.status_code})")
    data = resp.json()
    if not isinstance(data, dict) or not data.get("id_token"):
        raise OidcError("Resposta de token OIDC sem id_token")
    return data


async def verify_id_token(id_token: str, expected_nonce: str) -> dict[str, Any]:
    cfg = get_oidc_config()
    return await verify_rs256_jwt(
        id_token,
        expected_issuer=cfg["issuer"],
        expected_client_id=cfg["client_id"],
        expected_nonce=expected_nonce,
        clock_skew=cfg["clock_skew"],
    )


async def verify_logout_token(logout_token: str) -> tuple[str, str]:
    """Valida logout_token OIDC Back-Channel Logout 1.0 e retorna (iss, sub)."""
    cfg = get_oidc_config()
    claims = await verify_rs256_jwt(
        logout_token,
        expected_issuer=cfg["issuer"],
        expected_client_id=cfg["client_id"],
        expected_nonce=None,
        clock_skew=cfg["clock_skew"],
    )
    if "nonce" in claims:
        raise OidcError("logout_token não pode conter nonce")
    events = claims.get("events")
    if not isinstance(events, dict) or _BACKCHANNEL_LOGOUT_EVENT not in events:
        raise OidcError("logout_token sem evento backchannel-logout")
    return str(claims["iss"]).rstrip("/"), str(claims["sub"])


async def resolve_oidc_identity(iss: str, sub: str) -> dict[str, Any] | None:
    """Resolve vínculo explícito (iss, sub) ativo. Nunca faz auto-link por e-mail."""
    norm_iss = (iss or "").rstrip("/")
    if not norm_iss or not sub:
        return None
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT id, iss, sub, role, admin_id, agent_id, email, active "
            "FROM oidc_identities WHERE iss = ? AND sub = ? AND active = 1",
            (norm_iss, sub),
        ) as cur:
            row = await cur.fetchone()
    return dict(row) if row else None


async def bind_oidc_identity(
    iss: str,
    sub: str,
    role: str,
    *,
    admin_id: int | None = None,
    agent_id: int | None = None,
    email: str = "",
) -> None:
    """Grava ou atualiza vínculo explícito (iss, sub) para SSO."""
    if role not in ("admin", "gerente"):
        raise OidcError("Papel OIDC inválido")
    norm_iss = (iss or "").rstrip("/")
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO oidc_identities (iss, sub, role, admin_id, agent_id, email, active)
               VALUES (?, ?, ?, ?, ?, ?, 1)
               ON CONFLICT(iss, sub) DO UPDATE SET
                 role = excluded.role,
                 admin_id = excluded.admin_id,
                 agent_id = excluded.agent_id,
                 email = excluded.email,
                 active = 1""",
            (norm_iss, sub, role, admin_id, agent_id, email),
        )
        await db.commit()
