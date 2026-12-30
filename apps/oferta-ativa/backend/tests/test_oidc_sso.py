import base64
import hashlib
import json
import random
import time
from urllib.parse import parse_qs, urlparse

import pytest
from httpx import ASGITransport, AsyncClient


_ASN1_SHA256_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _is_probable_prime(n: int, rounds: int = 24) -> bool:
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if n == p:
            return True
        if n % p == 0:
            return False
    d = n - 1
    s = 0
    while d % 2 == 0:
        d //= 2
        s += 1
    rng = random.Random(n)
    for _ in range(rounds):
        a = rng.randrange(2, n - 1)
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _gen_prime(bits: int, seed: int) -> int:
    rng = random.Random(seed)
    while True:
        cand = rng.getrandbits(bits) | (1 << (bits - 1)) | 1
        if _is_probable_prime(cand):
            return cand


def _make_rsa_keypair(seed: int = 1337, bits: int = 1024):
    half = bits // 2
    p = _gen_prime(half, seed)
    q = _gen_prime(half, seed + 1)
    while q == p:
        q = _gen_prime(half, seed + 2)
    n = p * q
    phi = (p - 1) * (q - 1)
    e = 65537
    d = pow(e, -1, phi)
    k = (n.bit_length() + 7) // 8
    jwk = {
        "kty": "RSA",
        "use": "sig",
        "kid": f"test-kid-{seed}",
        "alg": "RS256",
        "n": _b64url_encode(n.to_bytes(k, "big")),
        "e": _b64url_encode(e.to_bytes((e.bit_length() + 7) // 8, "big")),
    }
    return {"n": n, "e": e, "d": d, "k": k, "jwk": jwk}


def _sign_rs256_jwt(header: dict, payload: dict, keypair: dict) -> str:
    h = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h}.{p}".encode("ascii")
    if header.get("alg") != "RS256":
        return f"{h}.{p}.{_b64url_encode(b'ignored')}"
    t = _ASN1_SHA256_PREFIX + hashlib.sha256(signing_input).digest()
    ps_len = keypair["k"] - len(t) - 3
    em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t
    sig_int = pow(int.from_bytes(em, "big"), keypair["d"], keypair["n"])
    sig = sig_int.to_bytes(keypair["k"], "big")
    return f"{h}.{p}.{_b64url_encode(sig)}"


KEY_PRIMARY = _make_rsa_keypair(seed=101, bits=1024)
KEY_OTHER = _make_rsa_keypair(seed=202, bits=1024)
ISSUER = "https://auth.imobos.win/realms/imobos"
CLIENT_ID = "imobos-oferta"
REDIRECT_URI = "https://oferta.imobos.win/auth/oidc/callback"


@pytest.mark.asyncio
async def test_verify_rs256_jwt_accepts_valid_and_rejects_invalid():
    import oidc

    now = time.time()
    base_header = {"alg": "RS256", "typ": "JWT", "kid": KEY_PRIMARY["jwk"]["kid"]}
    base_payload = {
        "iss": ISSUER,
        "sub": "user-uuid-123",
        "aud": CLIENT_ID,
        "exp": int(now + 300),
        "nbf": int(now - 5),
        "nonce": "nonce-abc",
    }
    jwks = {KEY_PRIMARY["jwk"]["kid"]: KEY_PRIMARY["jwk"]}

    valid = _sign_rs256_jwt(base_header, base_payload, KEY_PRIMARY)
    claims = await oidc.verify_rs256_jwt(
        valid,
        expected_issuer=ISSUER,
        expected_client_id=CLIENT_ID,
        expected_nonce="nonce-abc",
        jwks_by_kid=jwks,
        now=now,
    )
    assert claims["sub"] == "user-uuid-123"

    # Rejeita alg=none e HS256
    for bad_alg in ("none", "HS256"):
        bad = _sign_rs256_jwt({**base_header, "alg": bad_alg}, base_payload, KEY_PRIMARY)
        with pytest.raises(oidc.OidcError):
            await oidc.verify_rs256_jwt(
                bad, expected_issuer=ISSUER, expected_client_id=CLIENT_ID, jwks_by_kid=jwks, now=now
            )

    # Rejeita chave errada
    wrong_key = _sign_rs256_jwt(base_header, base_payload, KEY_OTHER)
    with pytest.raises(oidc.OidcError):
        await oidc.verify_rs256_jwt(
            wrong_key, expected_issuer=ISSUER, expected_client_id=CLIENT_ID, jwks_by_kid=jwks, now=now
        )

    # Rejeita payload adulterado
    tampered_parts = valid.split(".")
    tampered_payload = _b64url_encode(json.dumps({**base_payload, "sub": "evil"}).encode("utf-8"))
    tampered = f"{tampered_parts[0]}.{tampered_payload}.{tampered_parts[2]}"
    with pytest.raises(oidc.OidcError):
        await oidc.verify_rs256_jwt(
            tampered, expected_issuer=ISSUER, expected_client_id=CLIENT_ID, jwks_by_kid=jwks, now=now
        )

    # Rejeita exp, iss, aud e nonce inválidos
    cases = [
        ({**base_payload, "exp": int(now - 120)}, "nonce-abc"),
        ({**base_payload, "iss": "https://evil.example/realms/imobos"}, "nonce-abc"),
        ({**base_payload, "aud": "outro-client"}, "nonce-abc"),
        ({**base_payload, "nonce": "nonce-errado"}, "nonce-abc"),
    ]
    for payload, expected_nonce in cases:
        tok = _sign_rs256_jwt(base_header, payload, KEY_PRIMARY)
        with pytest.raises(oidc.OidcError):
            await oidc.verify_rs256_jwt(
                tok,
                expected_issuer=ISSUER,
                expected_client_id=CLIENT_ID,
                expected_nonce=expected_nonce,
                jwks_by_kid=jwks,
                now=now,
            )


@pytest.mark.asyncio
async def test_oidc_routes_fail_closed_bind_and_backchannel_logout(tmp_path, monkeypatch):
    import auth
    import main
    import models
    import oidc

    db_file = str(tmp_path / "test_oidc.db")
    monkeypatch.setattr(models, "DB_PATH", db_file)
    monkeypatch.setattr(auth, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    monkeypatch.setattr(oidc, "DB_PATH", db_file)
    monkeypatch.setattr(auth, "_SEED_ADMIN_NOME", "Admin Teste")
    monkeypatch.setattr(auth, "_SEED_ADMIN_EMAIL", "admin@imobos.win")
    monkeypatch.setattr(auth, "_SEED_ADMIN_PASSWORD", "SenhaForteTeste123!")

    await models.init_db()
    await auth.seed_admin_if_empty()

    monkeypatch.setenv("OIDC_ENABLED", "true")
    monkeypatch.setenv("OIDC_ISSUER", ISSUER)
    monkeypatch.setenv("OIDC_CLIENT_ID", CLIENT_ID)
    monkeypatch.setenv("OIDC_CLIENT_SECRET", "super-secret-for-test")
    monkeypatch.setenv("OIDC_REDIRECT_URI", REDIRECT_URI)
    oidc.clear_caches()

    transport = ASGITransport(app=main.app)
    async with AsyncClient(transport=transport, base_url="https://oferta.imobos.win") as ac:
        await _run_oidc_route_assertions(ac, oidc, monkeypatch)


async def _run_oidc_route_assertions(ac: AsyncClient, oidc, monkeypatch):

    async def fake_discovery(force_refresh=False):
        return {
            "authorization_endpoint": f"{ISSUER}/protocol/openid-connect/auth",
            "token_endpoint": f"{ISSUER}/protocol/openid-connect/token",
            "jwks_uri": f"{ISSUER}/protocol/openid-connect/certs",
        }

    async def fake_jwks(jwks_uri, force_refresh=False):
        return {KEY_PRIMARY["jwk"]["kid"]: KEY_PRIMARY["jwk"]}

    issued_tokens: dict[str, dict] = {}

    async def fake_exchange(code, code_verifier):
        payload = issued_tokens[code]
        header = {"alg": "RS256", "typ": "JWT", "kid": KEY_PRIMARY["jwk"]["kid"]}
        return {"id_token": _sign_rs256_jwt(header, payload, KEY_PRIMARY)}

    monkeypatch.setattr(oidc, "fetch_discovery", fake_discovery)
    monkeypatch.setattr(oidc, "fetch_jwks", fake_jwks)
    monkeypatch.setattr(oidc, "exchange_code_for_tokens", fake_exchange)

    # /health e /auth/oidc/config
    health = await ac.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "module": "oferta-ativa"}

    cfg_resp = await ac.get("/auth/oidc/config")
    assert cfg_resp.status_code == 200
    assert cfg_resp.json()["enabled"] is True

    # Inicia login PKCE S256
    login_resp = await ac.get("/auth/oidc/login", follow_redirects=False)
    assert login_resp.status_code == 302
    parsed = urlparse(login_resp.headers["location"])
    qs = parse_qs(parsed.query)
    assert qs["code_challenge_method"] == ["S256"]
    state_1 = qs["state"][0]
    nonce_1 = qs["nonce"][0]

    # (iss, sub) NÃO vinculado -> fail-closed
    issued_tokens["code-unbound"] = {
        "iss": ISSUER,
        "sub": "unbound-sub-999",
        "aud": CLIENT_ID,
        "exp": int(time.time() + 300),
        "nonce": nonce_1,
    }
    cb_unbound = await ac.get(
        f"/auth/oidc/callback?code=code-unbound&state={state_1}",
        cookies={"imobos_oferta_oidc_state": state_1},
        follow_redirects=False,
    )
    assert cb_unbound.status_code == 302
    assert cb_unbound.headers["location"] == "/?sso_error=acesso_nao_vinculado"
    assert "admin_session_token" not in cb_unbound.cookies

    # Reutilizar o mesmo state deve falhar (uso único)
    cb_replay = await ac.get(
        f"/auth/oidc/callback?code=code-unbound&state={state_1}",
        cookies={"imobos_oferta_oidc_state": state_1},
        follow_redirects=False,
    )
    assert cb_replay.status_code == 302
    assert cb_replay.headers["location"] == "/?sso_error=estado_invalido"

    # Vincula explicitamente admin -> callback cria sessão
    await oidc.bind_oidc_identity(
        ISSUER, "bound-admin-sub", "admin", admin_id=1, email="suporte@ricardosoares.ia.br"
    )
    login_resp_2 = await ac.get("/auth/oidc/login", follow_redirects=False)
    qs2 = parse_qs(urlparse(login_resp_2.headers["location"]).query)
    state_2 = qs2["state"][0]
    nonce_2 = qs2["nonce"][0]
    issued_tokens["code-bound"] = {
        "iss": ISSUER,
        "sub": "bound-admin-sub",
        "aud": CLIENT_ID,
        "exp": int(time.time() + 300),
        "nonce": nonce_2,
    }
    cb_bound = await ac.get(
        f"/auth/oidc/callback?code=code-bound&state={state_2}",
        cookies={"imobos_oferta_oidc_state": state_2},
        follow_redirects=False,
    )
    assert cb_bound.status_code == 302
    assert cb_bound.headers["location"] == "/"
    admin_cookie = cb_bound.cookies.get("admin_session_token")
    assert admin_cookie

    me_before = await ac.get("/auth/me", cookies={"admin_session_token": admin_cookie})
    assert me_before.status_code == 200
    assert me_before.json()["role"] == "superadmin"

    # Backchannel logout invalida a sessão
    logout_token = _sign_rs256_jwt(
        {"alg": "RS256", "typ": "JWT", "kid": KEY_PRIMARY["jwk"]["kid"]},
        {
            "iss": ISSUER,
            "sub": "bound-admin-sub",
            "aud": CLIENT_ID,
            "iat": int(time.time()),
            "exp": int(time.time() + 120),
            "events": {"http://schemas.openid.net/event/backchannel-logout": {}},
        },
        KEY_PRIMARY,
    )
    bc_resp = await ac.post(
        "/auth/oidc/backchannel-logout",
        data={"logout_token": logout_token},
    )
    assert bc_resp.status_code == 200
    assert bc_resp.json() == {"ok": True}

    me_after = await ac.get("/auth/me", cookies={"admin_session_token": admin_cookie})
    assert me_after.json().get("error") == "Não autenticado"
