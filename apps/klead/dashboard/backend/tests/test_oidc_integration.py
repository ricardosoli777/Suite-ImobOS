"""Testes unitários e de segurança da integração OIDC/Keycloak no KLEAD (MP-019 / MP-021)."""

from __future__ import annotations

import base64
import json
import os
import sys
import time
import urllib.parse
from pathlib import Path
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

os.environ.setdefault("DASHBOARD_SECRET", "a" * 64)
os.environ.setdefault("WEBHOOK_SECRET", "b" * 64)
os.environ.setdefault("COOKIE_SECURE", "true")

sys.path.insert(0, str(Path(__file__).parent.parent))

from services import auth_service as auth_svc
from services import oidc_service as oidc_svc

ISSUER = "https://auth.imobos.win/realms/imobos"
CLIENT_ID = "imobos-klead"
REDIRECT_URI = "https://crm.imobos.win/api/proxy/auth/oidc/callback"
APP_URL = "https://crm.imobos.win"
KID = "test-key-1"


def _int_to_b64url(n: int) -> str:
    byte_len = (n.bit_length() + 7) // 8
    return base64.urlsafe_b64encode(n.to_bytes(byte_len, "big")).decode("ascii").rstrip("=")


def _gen_rsa_pair():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub = priv.public_key()
    nums = pub.public_numbers()
    jwk = {
        "kty": "RSA",
        "kid": KID,
        "use": "sig",
        "alg": "RS256",
        "n": _int_to_b64url(nums.n),
        "e": _int_to_b64url(nums.e),
    }
    priv_pem = priv.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    return priv_pem, {"keys": [jwk]}


PRIV_PEM, JWKS_DOC = _gen_rsa_pair()


class _FakeResp:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self._body = body

    def json(self):
        return self._body


def _discovery_doc():
    return {
        "issuer": ISSUER,
        "authorization_endpoint": f"{ISSUER}/protocol/openid-connect/auth",
        "token_endpoint": f"{ISSUER}/protocol/openid-connect/token",
        "jwks_uri": f"{ISSUER}/protocol/openid-connect/certs",
    }


def _sign_id_token(sub: str, nonce: str, *, email: str = "owner@imobos.win", groups=None) -> str:
    now = int(time.time())
    payload = {
        "iss": ISSUER,
        "sub": sub,
        "aud": CLIENT_ID,
        "iat": now,
        "exp": now + 300,
        "nonce": nonce,
        "email": email,
        "email_verified": True,
    }
    if groups is not None:
        payload["groups"] = groups
    return jwt.encode(payload, PRIV_PEM, algorithm="RS256", headers={"kid": KID})


def _sign_logout_token(sub: str) -> str:
    now = int(time.time())
    payload = {
        "iss": ISSUER,
        "sub": sub,
        "aud": CLIENT_ID,
        "iat": now,
        "jti": f"logout-{now}-{sub}",
        "events": {oidc_svc.BACKCHANNEL_LOGOUT_EVENT: {}},
    }
    return jwt.encode(payload, PRIV_PEM, algorithm="RS256", headers={"kid": KID})


def _env_patch():
    return {
        "OIDC_ENABLED": "true",
        "OIDC_ISSUER": ISSUER,
        "OIDC_CLIENT_ID": CLIENT_ID,
        "OIDC_CLIENT_SECRET": "test-client-secret",
        "OIDC_REDIRECT_URI": REDIRECT_URI,
        "OIDC_POST_LOGOUT_REDIRECT_URI": f"{APP_URL}/login",
        "KLEAD_APP_URL": APP_URL,
    }


def _fake_requests_get(url, headers=None, timeout=None):
    if url.endswith("/.well-known/openid-configuration"):
        return _FakeResp(200, _discovery_doc())
    if url.endswith("/protocol/openid-connect/certs"):
        return _FakeResp(200, JWKS_DOC)
    return _FakeResp(404, {})


def _setup_test_user(email: str, *, funcao: str = "admin", status: str = "active", totp: bool = False):
    user = {
        "id": "u-1",
        "email": email,
        "nome": "Owner Test",
        "funcao": funcao,
        "status": status,
        "token_version": 0,
        "allowed_instances": ["inst-1"],
        "totp_enabled": totp,
    }
    return {email: user}


def _start_login(client: TestClient):
    r = client.get("/auth/oidc/login", follow_redirects=False)
    assert r.status_code == 302
    loc = r.headers["location"]
    parsed = urllib.parse.urlparse(loc)
    qs = urllib.parse.parse_qs(parsed.query)
    set_cookie = r.headers.get("set-cookie", "")
    state = qs["state"][0]
    nonce = qs["nonce"][0]
    return r, loc, qs, set_cookie, state, nonce


def test_oidc_config_and_login_redirect_pkce_and_cookie():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get):

        cfg = client.get("/auth/oidc/config")
        assert cfg.status_code == 200
        assert cfg.json() == {"enabled": True, "provider_label": "imobOS (SSO)"}

        _r, loc, qs, set_cookie, _state, _nonce = _start_login(client)
        assert loc.startswith(f"{ISSUER}/protocol/openid-connect/auth")
        assert qs["code_challenge_method"] == ["S256"]
        assert qs["redirect_uri"] == [REDIRECT_URI]
        assert qs["client_id"] == [CLIENT_ID]
        assert "klead_oidc_state=" in set_cookie
        assert "HttpOnly" in set_cookie
        assert "samesite=lax" in set_cookie.lower()
        assert "Secure" in set_cookie
        assert "Domain=" not in set_cookie


def test_oidc_callback_success_bound_user_issues_host_only_session():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)
    email = "owner@imobos.win"
    sub = "kc-sub-001"
    users = _setup_test_user(email, funcao="admin", status="active")

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch.dict(auth_svc._users, users, clear=True), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get), \
         patch("services.audit_log_service.record_event"):

        oidc_svc.bind_identity(ISSUER, sub, email, verified=True)
        _r, _loc, _qs, _sc, state, nonce = _start_login(client)
        id_tok = _sign_id_token(sub, nonce, email=email, groups=["superadmin"])

        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": id_tok})):
            cb = client.get(f"/auth/oidc/callback?code=code123&state={state}", follow_redirects=False)

        assert cb.status_code == 302
        assert cb.headers["location"] == f"{APP_URL}/"
        all_cookies = " | ".join(cb.headers.get_list("set-cookie"))
        assert "klead_token=" in all_cookies
        assert "Domain=" not in all_cookies
        # Grupo 'superadmin' no IdP nunca promove cargo local (T06)
        assert users[email]["funcao"] == "admin"

        # Replay do mesmo state/callback deve falhar (T04)
        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": id_tok})):
            replay = client.get(f"/auth/oidc/callback?code=code123&state={state}", follow_redirects=False)
        assert replay.status_code == 302
        assert "oidc_error=invalid_state" in replay.headers["location"]


def test_oidc_callback_denies_unbound_matching_email_and_inactive_user():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)
    email = "owner@imobos.win"
    users = _setup_test_user(email, funcao="admin", status="active")

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch.dict(auth_svc._users, users, clear=True), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get), \
         patch("services.audit_log_service.record_event"):

        # Mesmo e-mail, mas sem vínculo (iss, sub) -> negado (T01)
        _r, _loc, _qs, _sc, state1, nonce1 = _start_login(client)
        tok1 = _sign_id_token("unbound-sub", nonce1, email=email)
        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": tok1})):
            cb1 = client.get(f"/auth/oidc/callback?code=c1&state={state1}", follow_redirects=False)
        assert cb1.status_code == 302
        assert cb1.headers["location"] == f"{APP_URL}/login?oidc_error=account_not_linked"
        assert "klead_token=" not in " | ".join(cb1.headers.get_list("set-cookie"))

        # Vinculado, mas usuário local inativo -> negado (T09)
        users[email]["status"] = "revoked"
        oidc_svc.bind_identity(ISSUER, "inactive-sub", email, verified=True)
        _r2, _loc2, _qs2, _sc2, state2, nonce2 = _start_login(client)
        tok2 = _sign_id_token("inactive-sub", nonce2, email=email)
        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": tok2})):
            cb2 = client.get(f"/auth/oidc/callback?code=c2&state={state2}", follow_redirects=False)
        assert cb2.status_code == 302
        assert cb2.headers["location"] == f"{APP_URL}/login?oidc_error=account_inactive"


def test_oidc_callback_rejects_csrf_state_mismatch_and_alg_none():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)
    email = "owner@imobos.win"
    users = _setup_test_user(email, funcao="admin", status="active")

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch.dict(auth_svc._users, users, clear=True), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get), \
         patch("services.audit_log_service.record_event"):

        oidc_svc.bind_identity(ISSUER, "sub-sec", email, verified=True)

        # State divergente do cookie (T03)
        _r, _loc, _qs, _sc, state, nonce = _start_login(client)
        bad_cb = client.get("/auth/oidc/callback?code=c&state=state-forjado", follow_redirects=False)
        assert bad_cb.status_code == 302
        assert bad_cb.headers["location"] == f"{APP_URL}/login?oidc_error=invalid_state"

        # Token com alg=none rejeitado (T08) — inicia novo fluxo pois bad_cb limpou o cookie
        _r2, _loc2, _qs2, _sc2, state_none, nonce_none = _start_login(client)
        alg_none_tok = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).decode().rstrip("=")
        alg_none_payload = base64.urlsafe_b64encode(json.dumps({
            "iss": ISSUER, "sub": "sub-sec", "aud": CLIENT_ID,
            "iat": int(time.time()), "exp": int(time.time()) + 300, "nonce": nonce_none,
        }).encode()).decode().rstrip("=")
        forged = f"{alg_none_tok}.{alg_none_payload}."
        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": forged})):
            cb_none = client.get(f"/auth/oidc/callback?code=c&state={state_none}", follow_redirects=False)
        assert cb_none.status_code == 302
        assert cb_none.headers["location"] == f"{APP_URL}/login?oidc_error=auth_failed"


def test_oidc_callback_preserves_2fa_totp_without_url_token():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)
    email = "owner@imobos.win"
    sub = "sub-2fa"
    users = _setup_test_user(email, funcao="superadmin", status="active", totp=True)

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch.dict(auth_svc._users, users, clear=True), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get), \
         patch("services.auth_service.is_totp_enabled", return_value=True), \
         patch("services.auth_service.create_totp_pending_token", return_value="pending-tok-secret"), \
         patch("services.auth_service.consume_totp_pending_token", return_value=users[email]) as consume_2fa, \
         patch("services.audit_log_service.record_event"):

        oidc_svc.bind_identity(ISSUER, sub, email, verified=True)
        _r, _loc, _qs, _sc, state, nonce = _start_login(client)
        id_tok = _sign_id_token(sub, nonce, email=email)
        with patch("services.oidc_service.requests.post", return_value=_FakeResp(200, {"id_token": id_tok})):
            cb = client.get(f"/auth/oidc/callback?code=c2fa&state={state}", follow_redirects=False)

        assert cb.status_code == 302
        assert cb.headers["location"] == f"{APP_URL}/login?oidc_2fa=1"
        assert "pending-tok-secret" not in cb.headers["location"]
        cookies_str = " | ".join(cb.headers.get_list("set-cookie"))
        assert "klead_oidc_2fa=pending-tok-secret" in cookies_str
        assert "klead_token=" not in cookies_str

        verify_resp = client.post("/auth/2fa/verify", json={"pending_token": "", "code": "123456"})
        assert verify_resp.status_code == 200
        consume_2fa.assert_called_once_with("pending-tok-secret", "123456")
        assert "klead_token=" in " | ".join(verify_resp.headers.get_list("set-cookie"))


def test_oidc_backchannel_logout_revokes_active_jwt():
    import main as m

    oidc_svc.reset_memory_state()
    client = TestClient(m.app, base_url=APP_URL)
    email = "owner@imobos.win"
    sub = "sub-logout"
    users = _setup_test_user(email, funcao="superadmin", status="active")

    with patch.dict(os.environ, _env_patch(), clear=False), \
         patch.dict(auth_svc._users, users, clear=True), \
         patch("services.oidc_service.requests.get", side_effect=_fake_requests_get), \
         patch("services.audit_log_service.record_event"):

        oidc_svc.bind_identity(ISSUER, sub, email, verified=True)
        tok = auth_svc.create_token(email)
        assert auth_svc.verify_token(tok) is not None

        logout_tok = _sign_logout_token(sub)
        r = client.post(
            "/auth/oidc/backchannel-logout",
            data={"logout_token": logout_tok},
        )
        assert r.status_code == 200
        assert r.json() == {"ok": True}
        assert users[email]["token_version"] == 1
        assert auth_svc.verify_token(tok) is None
