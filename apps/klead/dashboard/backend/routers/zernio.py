"""
routers/zernio.py — Rotas de configuração, vínculos, contas autorizadas e webhook
Standard Webhooks v1 da integração Zernio v2 no KLEAD (ADR-021 / MP-030 / MP-031).
"""
from __future__ import annotations

import json
import logging
import os

from fastapi import APIRouter, HTTPException, Request, Security
from fastapi.responses import Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from core.limiter import limiter
from core.security import require_api_key
from core.state import instances, instances_lock
import services.auth_service as auth_svc
import services.crm_service as crm_svc
from services.auth_service import require_admin as _require_admin
from services import zernio_service as zernio_svc

logger = logging.getLogger("klead.zernio")

router = APIRouter(tags=["zernio"])

_PUBLIC_WEBHOOK_BASE = (os.getenv("PUBLIC_WEBHOOK_BASE", "") or "").rstrip("/")


class ZernioConfigPayload(BaseModel):
    enabled: bool = False
    api_key: str = ""
    webhook_secret: str = ""
    intake_authority: str = "meta_manual"
    capi_transport: str = "meta_manual"
    meta_capi_enabled: bool | None = None


class ZernioBindingsPayload(BaseModel):
    account_id: str = ""
    page_id: str = ""
    form_ids: list[str] = Field(default_factory=list)
    intake_authority: str | None = None


def _webhook_url() -> str:
    if _PUBLIC_WEBHOOK_BASE:
        return f"{_PUBLIC_WEBHOOK_BASE}/integrations/zernio/webhook"
    return "/integrations/zernio/webhook"


def _status_payload(instance_id: str, inst: dict, mask_secret) -> dict:
    api_key = inst.get("zernio_api_key", "")
    wh_secret = inst.get("zernio_webhook_secret", "")
    return {
        "ok": True,
        "instance_id": instance_id,
        "enabled": bool(inst.get("zernio_enabled")),
        "configured": bool(api_key and wh_secret),
        "api_key_masked": mask_secret(api_key) if api_key else "",
        "webhook_secret_configured": bool(wh_secret),
        "account_id": inst.get("zernio_account_id", ""),
        "page_id": inst.get("zernio_page_id", ""),
        "form_ids": list(inst.get("zernio_form_ids") or []),
        "intake_authority": inst.get("zernio_intake_authority") or "meta_manual",
        "capi_transport": inst.get("zernio_capi_transport") or "meta_manual",
        "effective_capi_transport": zernio_svc.resolve_capi_transport(inst),
        "webhook_url": _webhook_url(),
        "pending_bindings_count": zernio_svc.count_pending_bindings(),
    }


@router.get("/integrations/zernio/status/{instance_id}")
def zernio_status(instance_id: str, request: Request, _: str = Security(require_api_key)):
    user = auth_svc.require_instance_access(instance_id, request)
    if not auth_svc.can_access_instance(user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")
    mask_secret = request.app.state.mask_secret
    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        return _status_payload(instance_id, dict(inst), mask_secret)


@router.put("/integrations/zernio/config/{instance_id}")
def zernio_save_config(
    instance_id: str,
    payload: ZernioConfigPayload,
    request: Request,
    _: str = Security(require_api_key),
):
    admin_user = _require_admin(request)
    if not auth_svc.can_access_instance(admin_user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")

    intake_authority = (payload.intake_authority or "").strip().lower()
    if intake_authority not in zernio_svc.INTAKE_AUTHORITIES:
        raise HTTPException(400, f"intake_authority inválido: use {', '.join(zernio_svc.INTAKE_AUTHORITIES)}.")

    capi_transport = (payload.capi_transport or "").strip().lower()
    if capi_transport not in zernio_svc.CAPI_TRANSPORTS:
        raise HTTPException(400, f"capi_transport inválido: use {', '.join(zernio_svc.CAPI_TRANSPORTS)}.")

    if capi_transport == "zernio" and payload.meta_capi_enabled is True:
        raise HTTPException(
            400,
            "Exclusividade CAPI violada: não é permitido ativar Meta Manual e Zernio v2 ao mesmo tempo na mesma instância.",
        )

    is_masked = request.app.state.is_masked_secret
    mask_secret = request.app.state.mask_secret
    save_instance_config = request.app.state.save_instance_config

    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        inst["zernio_enabled"] = bool(payload.enabled)
        if payload.api_key and not is_masked(payload.api_key):
            inst["zernio_api_key"] = payload.api_key.strip()
        if payload.webhook_secret and not is_masked(payload.webhook_secret):
            inst["zernio_webhook_secret"] = payload.webhook_secret.strip()
        inst["zernio_intake_authority"] = intake_authority
        inst["zernio_capi_transport"] = capi_transport
        if capi_transport == "zernio":
            inst["meta_capi_enabled"] = False
        elif payload.meta_capi_enabled is not None:
            inst["meta_capi_enabled"] = bool(payload.meta_capi_enabled)
        snapshot = dict(inst)

    save_instance_config(instance_id)
    return _status_payload(instance_id, snapshot, mask_secret)


@router.get("/integrations/zernio/accounts/{instance_id}")
def zernio_list_accounts(instance_id: str, request: Request, _: str = Security(require_api_key)):
    admin_user = _require_admin(request)
    if not auth_svc.can_access_instance(admin_user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")
    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        api_key = (inst.get("zernio_api_key") or "").strip()
    if not api_key:
        raise HTTPException(400, "API Key Zernio não configurada nesta instância.")
    ok, assets, detail = zernio_svc.list_authorized_assets(api_key)
    if not ok:
        raise HTTPException(502, f"Falha ao consultar contas autorizadas na Zernio ({detail}).")
    return {
        "ok": True,
        "accounts": assets["accounts"],
        "pages": assets["pages"],
        "ad_accounts": assets["ad_accounts"],
        "business_managers": assets["business_managers"],
    }


@router.get("/integrations/zernio/lead-forms/{instance_id}")
def zernio_list_lead_forms(
    instance_id: str,
    request: Request,
    account_id: str = "",
    page_id: str = "",
    _: str = Security(require_api_key),
):
    admin_user = _require_admin(request)
    if not auth_svc.can_access_instance(admin_user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")
    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        api_key = (inst.get("zernio_api_key") or "").strip()
        eff_account_id = (account_id or "").strip() or (inst.get("zernio_account_id") or "").strip()
        eff_page_id = (page_id or "").strip() or (inst.get("zernio_page_id") or "").strip()
    if not api_key:
        raise HTTPException(400, "API Key Zernio não configurada nesta instância.")
    if not eff_account_id:
        raise HTTPException(400, "Informe o Account ID para listar formulários.")
    ok, forms, detail = zernio_svc.list_page_lead_forms(api_key, eff_account_id, eff_page_id)
    if not ok:
        raise HTTPException(502, f"Falha ao listar formulários de Lead Ads na Zernio ({detail}).")
    return {
        "ok": True,
        "account_id": eff_account_id,
        "page_id": eff_page_id,
        "forms": forms,
    }


@router.put("/integrations/zernio/bindings/{instance_id}")
def zernio_save_bindings(
    instance_id: str,
    payload: ZernioBindingsPayload,
    request: Request,
    _: str = Security(require_api_key),
):
    admin_user = _require_admin(request)
    if not auth_svc.can_access_instance(admin_user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")

    intake_authority = None
    if payload.intake_authority is not None:
        intake_authority = payload.intake_authority.strip().lower()
        if intake_authority not in zernio_svc.INTAKE_AUTHORITIES:
            raise HTTPException(400, f"intake_authority inválido: use {', '.join(zernio_svc.INTAKE_AUTHORITIES)}.")

    mask_secret = request.app.state.mask_secret
    save_instance_config = request.app.state.save_instance_config
    clean_forms = [str(fid).strip() for fid in (payload.form_ids or []) if str(fid).strip()]

    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        inst["zernio_account_id"] = payload.account_id.strip()
        inst["zernio_page_id"] = payload.page_id.strip()
        inst["zernio_form_ids"] = clean_forms
        if intake_authority is not None:
            inst["zernio_intake_authority"] = intake_authority
        snapshot = dict(inst)

    save_instance_config(instance_id)
    return _status_payload(instance_id, snapshot, mask_secret)


@router.delete("/integrations/zernio/config/{instance_id}")
def zernio_disconnect(instance_id: str, request: Request, _: str = Security(require_api_key)):
    admin_user = _require_admin(request)
    if not auth_svc.can_access_instance(admin_user, instance_id):
        raise HTTPException(403, "Você não tem acesso a esta instância.")
    save_instance_config = request.app.state.save_instance_config
    with instances_lock:
        inst = instances.get(instance_id)
        if not inst:
            raise HTTPException(404, f"Instância '{instance_id}' não encontrada.")
        inst["zernio_enabled"] = False
        inst["zernio_api_key"] = ""
        inst["zernio_webhook_secret"] = ""
        inst["zernio_account_id"] = ""
        inst["zernio_page_id"] = ""
        inst["zernio_form_ids"] = []
        inst["zernio_intake_authority"] = "meta_manual"
        if (inst.get("zernio_capi_transport") or "").strip().lower() == "zernio":
            inst["zernio_capi_transport"] = "disabled"
    save_instance_config(instance_id)
    return {"ok": True}


def _resolve_bound_instances(account_id: str, page_id: str, form_id: str) -> list[tuple[str, dict]]:
    matches: list[tuple[str, dict]] = []
    with instances_lock:
        for iid, inst in instances.items():
            if not inst.get("zernio_enabled"):
                continue
            if (inst.get("zernio_account_id") or "").strip() != account_id:
                continue
            if (inst.get("zernio_page_id") or "").strip() != page_id:
                continue
            form_filter = [str(f).strip() for f in (inst.get("zernio_form_ids") or []) if str(f).strip()]
            if form_filter and form_id not in form_filter:
                continue
            matches.append((iid, dict(inst)))
    return matches


def _process_zernio_webhook_sync(request: Request, headers: dict[str, str], raw_body: bytes):
    if len(raw_body) > zernio_svc.MAX_WEBHOOK_BYTES:
        return Response(status_code=413, content=json.dumps({"ok": False, "detail": "payload_too_large"}), media_type="application/json")

    with instances_lock:
        candidate_secrets = [
            (iid, (inst.get("zernio_webhook_secret") or "").strip())
            for iid, inst in instances.items()
            if inst.get("zernio_enabled") and (inst.get("zernio_webhook_secret") or "").strip()
        ]
    if not candidate_secrets:
        return Response(status_code=401, content=json.dumps({"ok": False, "detail": "no_zernio_webhook_configured"}), media_type="application/json")

    sig_valid = False
    last_status = 401
    last_reason = "invalid_signature"
    for _iid, secret in candidate_secrets:
        ok, status, reason = zernio_svc.verify_standard_webhook(secret, headers, raw_body)
        if ok:
            sig_valid = True
            break
        last_status = status
        last_reason = reason

    if not sig_valid:
        return Response(status_code=last_status, content=json.dumps({"ok": False, "detail": last_reason}), media_type="application/json")

    try:
        payload = json.loads(raw_body)
    except Exception:
        return Response(status_code=400, content=json.dumps({"ok": False, "detail": "invalid_json"}), media_type="application/json")

    ok_norm, lead_data, norm_err = zernio_svc.normalize_lead_received(payload)
    if not ok_norm:
        return Response(status_code=400, content=json.dumps({"ok": False, "detail": norm_err}), media_type="application/json")

    matches = _resolve_bound_instances(lead_data["account_id"], lead_data["page_id"], lead_data["form_id"])
    if len(matches) != 1:
        reason = "missing_binding" if len(matches) == 0 else "ambiguous_binding"
        zernio_svc.record_pending_binding(lead_data, reason=reason)
        return {"ok": True, "status": "pending_binding", "reason": reason}

    instance_id, inst = matches[0]
    intake_mode = (inst.get("zernio_intake_authority") or "meta_manual").strip().lower()
    accepted, dedupe_status = zernio_svc.record_delivery_once(
        instance_id=instance_id,
        event_id=lead_data["event_id"],
        page_id=lead_data["page_id"],
        leadgen_id=lead_data["leadgen_id"],
        intake_mode=intake_mode,
        payload_summary={"form_id": lead_data["form_id"], "account_id": lead_data["account_id"]},
    )
    if not accepted:
        return {"ok": True, "status": dedupe_status, "instance_id": instance_id}

    if intake_mode in ("shadow_compare", "meta_manual"):
        return {"ok": True, "status": "shadow_recorded", "instance_id": instance_id, "intake_authority": intake_mode}

    lead_record = crm_svc.upsert_lead(
        instancia_id=instance_id,
        nome=lead_data["nome"],
        telefone=lead_data["telefone"],
        email=lead_data["email"],
        cep=lead_data["cep"],
        origem="zernio-leads",
        campanha=lead_data["campanha"],
        leadgen_id=lead_data["leadgen_id"],
        source_meta=lead_data["source_meta"],
    ) or {"nome": lead_data["nome"], "telefone": lead_data["telefone"], "email": lead_data["email"], "leadgen_id": lead_data["leadgen_id"], "source_meta": lead_data["source_meta"]}

    seed_fn = getattr(request.app.state, "seed_meta_form_conversation", None)
    if callable(seed_fn):
        seed_fn(instance_id, lead_record, lead_data, "meta-leads")

    return {"ok": True, "status": "accepted", "instance_id": instance_id, "leadgen_id": lead_data["leadgen_id"]}


@router.post("/integrations/zernio/webhook")
@limiter.limit("120/minute")
async def receive_zernio_webhook(request: Request):
    raw_body = await request.body()
    headers = dict(request.headers)
    return await run_in_threadpool(_process_zernio_webhook_sync, request, headers, raw_body)
