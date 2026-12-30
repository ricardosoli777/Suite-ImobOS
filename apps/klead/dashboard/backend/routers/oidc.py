"""
routers/oidc.py — Rotas OIDC / Keycloak SSO do KLEAD (MP-019 / MP-021).

Fluxo confidencial Authorization Code + PKCE S256:
- Cookies host-only (HttpOnly, Secure, SameSite=Lax, sem atributo Domain).
- Zero tokens em URL, logs ou localStorage.
- Vínculo estrito (iss, sub) -> user_email (deny-by-default; sem auto-link por e-mail).
- Preserva 2FA TOTP via cookie klead_oidc_2fa HttpOnly.
- Backchannel logout revoga sessões locais via incremento de token_version.
"""
from __future__ import annotations

import logging
import os

from fastapi import APIRouter, HTTPException, Request, Security
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from core.limiter import limiter
from core.security import require_api_key
from routers.auth import _issue_session
import services.audit_log_service as audit_log_svc
import services.auth_service as auth_svc
from services.auth_service import auth_cookie_options, require_superadmin
from services import oidc_service as oidc_svc

logger = logging.getLogger("klead.oidc")

router = APIRouter(tags=["oidc"])


class OidcBindingPayload(BaseModel):
    issuer: str
    subject: str
    user_email: str
    verified: bool = True


class OidcUnbindPayload(BaseModel):
    issuer: str
    subject: str


def _app_url() -> str:
    return (os.getenv("KLEAD_APP_URL", "") or "").strip().rstrip("/")


def _error_redirect(code: str) -> RedirectResponse:
    target = f"{_app_url()}/login?oidc_error={code}"
    resp = RedirectResponse(target, status_code=302)
    resp.delete_cookie(oidc_svc.STATE_COOKIE_NAME, **auth_cookie_options())
    return resp


@router.get("/auth/oidc/config")
def oidc_config():
    return {
        "enabled": oidc_svc.is_oidc_enabled(),
        "provider_label": "imobOS (SSO)",
    }


@router.get("/auth/oidc/login")
@limiter.limit("20/minute")
def oidc_login(request: Request):
    if not oidc_svc.is_oidc_enabled():
        return _error_redirect("disabled")
    try:
        auth_url, signed_cookie = oidc_svc.build_authorization_url()
    except Exception as exc:
        logger.warning(f"[OIDC] Falha ao iniciar login SSO: {type(exc).__name__}")
        return _error_redirect("idp_unavailable")
    resp = RedirectResponse(auth_url, status_code=302)
    resp.set_cookie(
        key=oidc_svc.STATE_COOKIE_NAME,
        value=signed_cookie,
        max_age=oidc_svc.STATE_TTL_SECONDS,
        **auth_cookie_options(),
    )
    return resp


@router.get("/auth/oidc/callback")
@limiter.limit("20/minute")
def oidc_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
):
    _, _, ip = audit_log_svc.actor_from_request(request)
    if error:
        return _error_redirect("idp_denied")
    if not code or not state:
        return _error_redirect("invalid_state")

    state_cookie = request.cookies.get(oidc_svc.STATE_COOKIE_NAME, "")
    try:
        claims = oidc_svc.exchange_code_for_claims(code, state, state_cookie)
    except oidc_svc.OidcError as exc:
        if exc.code in ("invalid_state", "nonce_mismatch"):
            audit_log_svc.record_event(
                action="oidc_login_denied",
                target_type="oidc",
                target_id=exc.code,
                detail="Falha de validação CSRF/nonce no callback OIDC",
                ip=ip,
            )
            return _error_redirect("invalid_state")
        audit_log_svc.record_event(
            action="oidc_login_denied",
            target_type="oidc",
            target_id=exc.code,
            detail="Falha na validação criptográfica ou troca de código OIDC",
            ip=ip,
        )
        return _error_redirect("auth_failed")
    except Exception as exc:
        logger.warning(f"[OIDC] Erro inesperado no callback: {type(exc).__name__}")
        return _error_redirect("auth_failed")

    issuer = str(claims.get("iss") or "")
    subject = str(claims.get("sub") or "")
    bound_email = oidc_svc.resolve_bound_email(issuer, subject)
    if not bound_email:
        audit_log_svc.record_event(
            action="oidc_login_denied",
            target_type="oidc",
            target_id=subject[:64],
            detail="Identidade (iss, sub) sem vínculo explícito no KLEAD",
            ip=ip,
        )
        return _error_redirect("account_not_linked")

    user = auth_svc.get_user_by_email(bound_email)
    if not user or user.get("status") != "active":
        audit_log_svc.record_event(
            action="oidc_login_denied",
            target_type="user",
            target_id=bound_email,
            detail="Usuário local ausente ou inativo",
            ip=ip,
        )
        return _error_redirect("account_inactive")

    if auth_svc.is_totp_enabled(user):
        pending_token = auth_svc.create_totp_pending_token(user["email"])
        resp = RedirectResponse(f"{_app_url()}/login?oidc_2fa=1", status_code=302)
        resp.delete_cookie(oidc_svc.STATE_COOKIE_NAME, **auth_cookie_options())
        resp.set_cookie(
            key=oidc_svc.PENDING_2FA_COOKIE_NAME,
            value=pending_token,
            max_age=300,
            **auth_cookie_options(),
        )
        audit_log_svc.record_event(
            actor_email=user["email"],
            actor_funcao=user.get("funcao", ""),
            action="oidc_2fa_required",
            target_type="user",
            target_id=user["email"],
            detail="Login SSO validado; aguardando código 2FA TOTP",
            ip=ip,
        )
        return resp

    resp = RedirectResponse(f"{_app_url()}/", status_code=302)
    resp.delete_cookie(oidc_svc.STATE_COOKIE_NAME, **auth_cookie_options())
    _issue_session(user, resp)
    audit_log_svc.record_event(
        actor_email=user["email"],
        actor_funcao=user.get("funcao", ""),
        action="oidc_login_ok",
        target_type="user",
        target_id=user["email"],
        detail="Login SSO via Keycloak concluído",
        ip=ip,
    )
    return resp


@router.post("/auth/oidc/backchannel-logout")
@limiter.limit("30/minute")
async def oidc_backchannel_logout(request: Request):
    if not oidc_svc.is_oidc_enabled():
        raise HTTPException(400, "invalid_request")
    form = await request.form()
    logout_token = str(form.get("logout_token") or "").strip()
    if not logout_token:
        raise HTTPException(400, "invalid_request")
    try:
        claims = oidc_svc.verify_backchannel_logout_token(logout_token)
    except oidc_svc.OidcError:
        raise HTTPException(400, "invalid_logout_token")

    issuer = str(claims.get("iss") or "")
    subject = str(claims.get("sub") or "")
    bound_email = oidc_svc.resolve_bound_email(issuer, subject)
    if bound_email:
        revoked = auth_svc.revoke_user_sessions(bound_email)
        _, _, ip = audit_log_svc.actor_from_request(request)
        audit_log_svc.record_event(
            actor_email=bound_email,
            actor_funcao="",
            action="oidc_backchannel_logout",
            target_type="user",
            target_id=bound_email,
            detail=f"Backchannel logout processado (sessões revogadas={revoked})",
            ip=ip,
        )
    return {"ok": True}


@router.get("/auth/oidc/bindings")
def oidc_list_bindings(request: Request, _: str = Security(require_api_key)):
    require_superadmin(request)
    return {"ok": True, "bindings": oidc_svc.list_bindings()}


@router.post("/auth/oidc/bindings")
def oidc_create_binding(
    payload: OidcBindingPayload,
    request: Request,
    _: str = Security(require_api_key),
):
    actor = require_superadmin(request)
    target_email = (payload.user_email or "").strip().lower()
    if not auth_svc.get_user_by_email(target_email):
        raise HTTPException(404, "Usuário local não encontrado.")
    rec = oidc_svc.bind_identity(payload.issuer, payload.subject, target_email, verified=payload.verified)
    _, _, ip = audit_log_svc.actor_from_request(request)
    audit_log_svc.record_event(
        actor_email=actor.get("email", ""),
        actor_funcao=actor.get("funcao", ""),
        action="oidc_binding_created",
        target_type="user",
        target_id=target_email,
        detail="Vínculo explícito (iss, sub) gravado",
        ip=ip,
    )
    return {"ok": True, "binding": rec}


@router.delete("/auth/oidc/bindings")
def oidc_delete_binding(
    payload: OidcUnbindPayload,
    request: Request,
    _: str = Security(require_api_key),
):
    actor = require_superadmin(request)
    removed = oidc_svc.unbind_identity(payload.issuer, payload.subject)
    _, _, ip = audit_log_svc.actor_from_request(request)
    audit_log_svc.record_event(
        actor_email=actor.get("email", ""),
        actor_funcao=actor.get("funcao", ""),
        action="oidc_binding_removed",
        target_type="oidc",
        target_id=payload.subject[:64],
        detail=f"Vínculo explícito removido={removed}",
        ip=ip,
    )
    return {"ok": True, "removed": removed}
