"""
Serviço de integração Zernio v2 para o KLEAD (ADR-021 / MP-030 / MP-031).

Cobre:
- Verificação de webhook Standard Webhooks v1 (HMAC-SHA256, janela 300s, limite 256 KiB).
- Normalização de eventos `lead.received` (Meta Lead Ads via Zernio).
- Deduplicação idempotente de entrega e chave canônica (instance_id, page_id, leadgen_id).
  Em memória com lock + persistência aditiva em PostgreSQL quando configurado.
- Consulta de contas/páginas autorizadas (`GET /v2/accounts`).
- Despacho exclusivo de eventos CRM -> Meta CAPI via `POST /v2/tracking/events`.

Usa apenas biblioteca padrão + `requests` (zero novas dependências).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import threading
import time
from typing import Any

import requests

from services import pg_pool

logger = logging.getLogger("klead.zernio")

ZERNIO_API_BASE = "https://api.zernio.com/v2"
ZERNIO_V1_API_BASE = "https://zernio.com/api/v1"
MAX_WEBHOOK_BYTES = 262144  # 256 KiB
MAX_CLOCK_SKEW_SECONDS = 300
INTAKE_AUTHORITIES = ("meta_manual", "zernio", "shadow_compare")
CAPI_TRANSPORTS = ("disabled", "meta_manual", "zernio")

STAGE_TO_CAPI_EVENT: dict[str, dict[str, Any]] = {
    "lead": {"eventName": "Lead", "requiresValue": False},
    "contato": {"eventName": "Contact", "requiresValue": False},
    "contato_quente": {"eventName": "ContatoQuente", "requiresValue": False},
    "agendamento": {"eventName": "Schedule", "requiresValue": False},
    "visita": {"eventName": "Visita", "requiresValue": False},
    "venda": {"eventName": "Purchase", "requiresValue": True},
}

_EVENT_NAME_TO_STAGE: dict[str, str] = {
    "Lead": "lead",
    "Contact": "contato",
    "SubmitApplication": "contato_quente",
    "ContatoQuente": "contato_quente",
    "Schedule": "agendamento",
    "Visita": "visita",
    "Purchase": "venda",
}

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS zernio_deliveries (
    instance_id varchar(128) NOT NULL,
    provider varchar(32) NOT NULL DEFAULT 'zernio',
    event_id varchar(255) NOT NULL,
    meta_page_id varchar(128) NOT NULL DEFAULT '',
    leadgen_id varchar(128) NOT NULL DEFAULT '',
    intake_mode varchar(32) NOT NULL DEFAULT 'zernio',
    status varchar(32) NOT NULL DEFAULT 'accepted',
    payload_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
    received_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (instance_id, provider, event_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS zernio_deliveries_canonical_uidx
    ON zernio_deliveries (instance_id, meta_page_id, leadgen_id)
    WHERE meta_page_id <> '' AND leadgen_id <> '';

CREATE TABLE IF NOT EXISTS zernio_pending_bindings (
    event_id varchar(255) PRIMARY KEY,
    account_id varchar(128) NOT NULL DEFAULT '',
    page_id varchar(128) NOT NULL DEFAULT '',
    form_id varchar(128) NOT NULL DEFAULT '',
    leadgen_id varchar(128) NOT NULL DEFAULT '',
    reason varchar(64) NOT NULL DEFAULT 'missing_binding',
    received_at timestamptz NOT NULL DEFAULT now()
);
"""

_lock = threading.Lock()
_mem_deliveries: set[tuple[str, str, str]] = set()
_mem_canonical: set[tuple[str, str, str]] = set()
_mem_pending: dict[str, dict[str, Any]] = {}
_schema_ensured = False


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
        logger.warning(f"[ZERNIO] Falha ao garantir schema Postgres (seguindo com memória): {exc}")
        return False


def reset_memory_state() -> None:
    """Auxiliar para testes unitários isolados."""
    with _lock:
        _mem_deliveries.clear()
        _mem_canonical.clear()
        _mem_pending.clear()


def normalize_br_phone(raw: str) -> str:
    digits = re.sub(r"\D+", "", str(raw or ""))
    if len(digits) in (10, 11) and not digits.startswith("55"):
        return "55" + digits
    return digits


def _parse_brl_value(raw: Any) -> float:
    if isinstance(raw, (int, float)):
        return float(raw) if raw > 0 else 0.0
    clean = re.sub(r"[^\d.,]", "", str(raw or "")).strip()
    if not clean:
        return 0.0
    try:
        if "." in clean and "," in clean:
            if clean.rfind(".") > clean.rfind(","):
                clean = clean.replace(",", "")
            else:
                clean = clean.replace(".", "").replace(",", ".")
        elif "." in clean:
            after = len(clean) - clean.rfind(".") - 1
            if after == 3 or clean.count(".") > 1:
                clean = clean.replace(".", "")
        elif "," in clean:
            after = len(clean) - clean.rfind(",") - 1
            if after == 3 or clean.count(",") > 1:
                clean = clean.replace(",", "")
            else:
                clean = clean.replace(",", ".")
        val = float(clean)
        return val if val > 0 else 0.0
    except (ValueError, TypeError):
        return 0.0


def _decode_webhook_secret(secret: str) -> bytes:
    cleaned = (secret or "").strip()
    if cleaned.startswith("whsec_"):
        raw_part = cleaned[len("whsec_"):]
        try:
            return base64.b64decode(raw_part)
        except Exception:
            return cleaned.encode("utf-8")
    return cleaned.encode("utf-8")


def sign_standard_webhook(secret: str, webhook_id: str, timestamp: int, raw_body: bytes) -> str:
    key = _decode_webhook_secret(secret)
    signed_content = f"{webhook_id}.{timestamp}.".encode("utf-8") + raw_body
    digest = hmac.new(key, signed_content, hashlib.sha256).digest()
    return "v1," + base64.b64encode(digest).decode("ascii")


def verify_standard_webhook(
    secret: str,
    headers: dict[str, str],
    raw_body: bytes,
    now_ts: int | None = None,
    max_skew_seconds: int = MAX_CLOCK_SKEW_SECONDS,
    max_bytes: int = MAX_WEBHOOK_BYTES,
) -> tuple[bool, int, str]:
    if len(raw_body) > max_bytes:
        return False, 413, "payload_too_large"
    if not (secret or "").strip():
        return False, 401, "missing_secret"

    lowered = {k.lower(): v for k, v in headers.items()}
    wid = (lowered.get("webhook-id") or "").strip()
    wts_str = (lowered.get("webhook-timestamp") or "").strip()
    wsig = (lowered.get("webhook-signature") or "").strip()
    if not (wid and wts_str and wsig):
        return False, 401, "missing_headers"
    try:
        wts = int(wts_str)
    except ValueError:
        return False, 401, "invalid_timestamp"

    ref_now = int(time.time()) if now_ts is None else int(now_ts)
    if abs(ref_now - wts) > max_skew_seconds:
        return False, 401, "timestamp_expired"

    expected = sign_standard_webhook(secret, wid, wts, raw_body)
    valid = any(hmac.compare_digest(part.strip(), expected) for part in wsig.split(" ") if part.strip())
    if not valid:
        return False, 401, "invalid_signature"
    return True, 200, "ok"


def normalize_lead_received(payload: dict[str, Any]) -> tuple[bool, dict[str, Any], str]:
    if not isinstance(payload, dict):
        return False, {}, "invalid_payload"
    event_type = str(payload.get("eventType") or "").strip()
    if event_type != "lead.received":
        return False, {}, "unsupported_event_type"

    event_id = str(payload.get("eventId") or "").strip()
    data = payload.get("data") or {}
    if not isinstance(data, dict):
        return False, {}, "invalid_data"

    leadgen_id = str(data.get("leadgenId") or "").strip()
    page_id = str(data.get("pageId") or "").strip()
    form_id = str(data.get("formId") or "").strip()
    account_id = str(data.get("accountId") or "").strip()
    if not (event_id and leadgen_id and page_id and form_id and account_id):
        return False, {}, "missing_required_fields"

    raw_fields = data.get("fields") or {}
    if not isinstance(raw_fields, dict):
        raw_fields = {}

    lowered_fields = {str(k).strip().lower(): str(v).strip() for k, v in raw_fields.items() if v not in (None, "")}
    nome = (
        lowered_fields.get("nome")
        or lowered_fields.get("full_name")
        or lowered_fields.get("nome_completo")
        or lowered_fields.get("name")
        or ""
    )
    telefone = normalize_br_phone(
        lowered_fields.get("telefone")
        or lowered_fields.get("phone_number")
        or lowered_fields.get("phone")
        or lowered_fields.get("whatsapp")
        or ""
    )
    email = (lowered_fields.get("email") or lowered_fields.get("e-mail") or "").lower()
    cep = re.sub(r"\D+", "", lowered_fields.get("cep") or lowered_fields.get("postal_code") or "")

    skip_keys = {"nome", "full_name", "nome_completo", "name", "telefone", "phone_number", "phone", "whatsapp", "email", "e-mail", "cep", "postal_code"}
    extras = [f"{k}: {v}" for k, v in raw_fields.items() if str(k).strip().lower() not in skip_keys and v not in (None, "")]

    normalized = {
        "event_id": event_id,
        "timestamp": str(payload.get("timestamp") or ""),
        "leadgen_id": leadgen_id,
        "page_id": page_id,
        "form_id": form_id,
        "account_id": account_id,
        "nome": nome,
        "telefone": telefone,
        "email": email,
        "cep": cep,
        "campanha": str(data.get("campaignName") or ""),
        "extras_formatted": "\n".join(extras),
        "fields": raw_fields,
        "source_meta": {
            "provider": "zernio",
            "zernio_event_id": event_id,
            "zernio_account_id": account_id,
            "page_id": page_id,
            "form_id": form_id,
            "leadgen_id": leadgen_id,
            "ad_id": str(data.get("adId") or ""),
            "ad_name": str(data.get("adName") or ""),
            "adset_id": str(data.get("adsetId") or ""),
            "campaign_id": str(data.get("campaignId") or ""),
            "campaign_name": str(data.get("campaignName") or ""),
            "platform": str(data.get("platform") or "meta"),
            "created_time": str(data.get("createdTime") or ""),
            "lead_fields": raw_fields,
        },
    }
    return True, normalized, ""


def record_delivery_once(
    instance_id: str,
    event_id: str,
    page_id: str,
    leadgen_id: str,
    intake_mode: str,
    payload_summary: dict[str, Any] | None = None,
) -> tuple[bool, str]:
    """Registra entrega atomicamente. Bloqueia duplicata de event_id ou chave canônica."""
    d_key = (instance_id, "zernio", event_id)
    c_key = (instance_id, page_id, leadgen_id)

    with _lock:
        if d_key in _mem_deliveries:
            return False, "duplicate_delivery"
        if page_id and leadgen_id and c_key in _mem_canonical:
            return False, "duplicate_canonical"

        if _ensure_schema():
            try:
                conn = pg_pool.get_connection(_pg_settings())
                try:
                    cur = conn.cursor()
                    cur.execute(
                        """
                        INSERT INTO zernio_deliveries
                            (instance_id, provider, event_id, meta_page_id, leadgen_id, intake_mode, status, payload_summary)
                        VALUES (%s, 'zernio', %s, %s, %s, %s, 'accepted', %s::jsonb)
                        """,
                        (
                            instance_id,
                            event_id,
                            page_id,
                            leadgen_id,
                            intake_mode,
                            json.dumps(payload_summary or {}),
                        ),
                    )
                    conn.commit()
                    cur.close()
                finally:
                    conn.close()
            except Exception as exc:
                msg = str(exc).lower()
                if "duplicate key" in msg or "unique" in msg:
                    if "canonical" in msg:
                        _mem_canonical.add(c_key)
                        return False, "duplicate_canonical"
                    _mem_deliveries.add(d_key)
                    return False, "duplicate_delivery"
                logger.warning(f"[ZERNIO] Falha ao persistir entrega no Postgres (mantendo controle local): {exc}")

        _mem_deliveries.add(d_key)
        if page_id and leadgen_id:
            _mem_canonical.add(c_key)
        return True, "accepted"


def record_pending_binding(lead_data: dict[str, Any], reason: str = "missing_binding") -> None:
    eid = str(lead_data.get("event_id") or "")
    if not eid:
        return
    record = {
        "event_id": eid,
        "account_id": str(lead_data.get("account_id") or ""),
        "page_id": str(lead_data.get("page_id") or ""),
        "form_id": str(lead_data.get("form_id") or ""),
        "leadgen_id": str(lead_data.get("leadgen_id") or ""),
        "reason": reason,
    }
    with _lock:
        _mem_pending[eid] = record
        if _ensure_schema():
            try:
                conn = pg_pool.get_connection(_pg_settings())
                try:
                    cur = conn.cursor()
                    cur.execute(
                        """
                        INSERT INTO zernio_pending_bindings (event_id, account_id, page_id, form_id, leadgen_id, reason)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        ON CONFLICT (event_id) DO NOTHING
                        """,
                        (record["event_id"], record["account_id"], record["page_id"], record["form_id"], record["leadgen_id"], reason),
                    )
                    conn.commit()
                    cur.close()
                finally:
                    conn.close()
            except Exception as exc:
                logger.warning(f"[ZERNIO] Falha ao registrar pending_binding no Postgres: {exc}")


def count_pending_bindings() -> int:
    with _lock:
        return len(_mem_pending)


def _extract_raw_items(body: Any) -> list[Any]:
    if isinstance(body, dict):
        if isinstance(body.get("data"), list):
            return body["data"]
        if isinstance(body.get("accounts"), list):
            return body["accounts"]
        if isinstance(body.get("pages"), list):
            return body["pages"]
        return []
    if isinstance(body, list):
        return body
    return []


def _fetch_paginated_v2(
    url: str,
    headers: dict[str, str],
    *,
    base_params: dict[str, str] | None = None,
    timeout: int = 15,
    max_pages: int = 10,
) -> tuple[bool, list[Any], str]:
    items: list[Any] = []
    cursor = ""
    seen_cursors: set[str] = set()

    for _ in range(max_pages):
        req_params = dict(base_params or {})
        if cursor:
            req_params["cursor"] = cursor
        if req_params:
            resp = requests.get(url, headers=headers, params=req_params, timeout=timeout)
        else:
            resp = requests.get(url, headers=headers, timeout=timeout)
        if resp.status_code != 200:
            if not items:
                return False, [], f"http_{resp.status_code}"
            break
        body = resp.json()
        items.extend(_extract_raw_items(body))

        pagination = body.get("pagination") if isinstance(body, dict) else None
        if not isinstance(pagination, dict) or not pagination.get("hasMore"):
            break
        next_cursor = str(pagination.get("nextCursor") or "").strip()
        if not next_cursor or next_cursor in seen_cursors:
            break
        seen_cursors.add(next_cursor)
        cursor = next_cursor

    return True, items, ""


def list_authorized_accounts(api_key: str) -> tuple[bool, list[dict[str, Any]], str]:
    key = (api_key or "").strip()
    if not key:
        return False, [], "zernio_api_key_missing"
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}
    try:
        ok, raw_items, err = _fetch_paginated_v2(
            f"{ZERNIO_API_BASE}/accounts",
            headers,
            timeout=15,
            max_pages=10,
        )
        if not ok:
            return False, [], err

        # Enriquecimento best-effort via v1 para obter selectedPageId/Name/leadgenSubscribed
        v1_meta_by_id: dict[str, dict[str, Any]] = {}
        try:
            r_v1 = requests.get(f"{ZERNIO_V1_API_BASE}/accounts", headers=headers, timeout=6)
            if r_v1.status_code == 200:
                b_v1 = r_v1.json()
                v1_items = b_v1.get("accounts") if isinstance(b_v1, dict) else b_v1 if isinstance(b_v1, list) else []
                if isinstance(v1_items, list):
                    for v1_item in v1_items:
                        if not isinstance(v1_item, dict):
                            continue
                        vid = str(v1_item.get("_id") or v1_item.get("id") or "").strip()
                        meta = v1_item.get("metadata")
                        if vid and isinstance(meta, dict):
                            v1_meta_by_id[vid] = meta
        except Exception as exc:
            logger.debug(f"[ZERNIO] Enriquecimento v1 indisponível (mantendo lista v2): {type(exc).__name__}")

        accounts: list[dict[str, Any]] = []
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            acc_id = str(item.get("id") or item.get("_id") or "").strip()
            meta = v1_meta_by_id.get(acc_id) or (item.get("metadata") if isinstance(item.get("metadata"), dict) else {})
            display_name = str(item.get("displayName") or "").strip()
            username = str(item.get("username") or "").strip()
            name = str(display_name or item.get("name") or username or "").strip()
            platform = str(item.get("platform") or "").strip()
            page_id = str(meta.get("selectedPageId") or item.get("pageId") or item.get("page_id") or "").strip()
            page_name = str(meta.get("selectedPageName") or "").strip()
            leadgen_sub = bool(meta.get("leadgenSubscribed")) if "leadgenSubscribed" in meta else None
            status = str(item.get("status") or "").strip()

            normalized = dict(item)
            normalized.update({
                "id": acc_id,
                "name": name,
                "displayName": display_name,
                "username": username,
                "platform": platform,
                "page_id": page_id,
                "page_name": page_name,
                "leadgen_subscribed": leadgen_sub,
                "status": status,
            })
            accounts.append(normalized)
        return True, accounts, ""
    except Exception as exc:
        logger.warning(f"[ZERNIO] Erro ao listar contas autorizadas: {type(exc).__name__}")
        return False, [], "request_failed"


def list_authorized_assets(api_key: str) -> tuple[bool, dict[str, Any], str]:
    """Lista conexões, todas as Páginas do Facebook e BMs/Contas de Anúncio da chave Zernio."""
    ok, accounts, detail = list_authorized_accounts(api_key)
    if not ok:
        return False, {}, detail

    key = (api_key or "").strip()
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}

    # 1. Páginas do Facebook (prioriza conexões 'facebook'; fallback para 'metaads')
    page_sources = [a for a in accounts if str(a.get("platform") or "").strip().lower() == "facebook"]
    if not page_sources:
        page_sources = [a for a in accounts if str(a.get("platform") or "").strip().lower() == "metaads"]

    pages: list[dict[str, Any]] = []
    seen_pages: set[tuple[str, str]] = set()
    for acc in page_sources:
        acc_id = str(acc.get("id") or "").strip()
        if not acc_id:
            continue
        plat = str(acc.get("platform") or "").strip().lower()
        selected_page_id = str(acc.get("page_id") or "").strip()
        raw_pages: list[Any] = []

        try:
            ok_dest, dest_items, _ = _fetch_paginated_v2(
                f"{ZERNIO_API_BASE}/accounts/{acc_id}/destinations?refresh=true",
                headers,
                timeout=10,
                max_pages=10,
            )
            if ok_dest and dest_items:
                raw_pages = dest_items
        except Exception as exc:
            logger.debug(f"[ZERNIO] Destinations indisponível para {acc_id}: {type(exc).__name__}")

        if not raw_pages and plat == "facebook":
            try:
                r_fp = requests.get(
                    f"{ZERNIO_V1_API_BASE}/accounts/{acc_id}/facebook-page",
                    headers=headers,
                    timeout=8,
                )
                if r_fp.status_code == 200:
                    b_fp = r_fp.json()
                    if isinstance(b_fp, dict):
                        if not selected_page_id and b_fp.get("selectedPageId"):
                            selected_page_id = str(b_fp.get("selectedPageId")).strip()
                        if isinstance(b_fp.get("pages"), list):
                            raw_pages = b_fp["pages"]
            except Exception as exc:
                logger.debug(f"[ZERNIO] Fallback v1 facebook-page indisponível para {acc_id}: {type(exc).__name__}")

        if not raw_pages and selected_page_id:
            raw_pages = [{
                "id": selected_page_id,
                "name": str(acc.get("page_name") or acc.get("name") or selected_page_id).strip(),
                "username": str(acc.get("username") or "").strip(),
            }]

        for p in raw_pages:
            if not isinstance(p, dict):
                continue
            page_id = str(p.get("id") or p.get("pageId") or p.get("page_id") or "").strip()
            if not page_id:
                continue
            dedupe_key = (acc_id, page_id)
            if dedupe_key in seen_pages:
                continue
            seen_pages.add(dedupe_key)
            page_name = str(p.get("name") or p.get("pageName") or p.get("displayName") or page_id).strip()
            pages.append({
                "account_id": acc_id,
                "account_name": str(acc.get("name") or "").strip(),
                "platform": plat,
                "page_id": page_id,
                "page_name": page_name or page_id,
                "username": str(p.get("username") or "").strip(),
                "category": str(p.get("category") or "").strip(),
                "is_default_webhook_page": bool(selected_page_id and page_id == selected_page_id),
                "leadgen_subscribed": acc.get("leadgen_subscribed"),
            })

    pages.sort(key=lambda p: p["page_name"].lower())

    # 2. BMs e Contas de Anúncio (v2 /ad-accounts enriquecido por v1 /ads/accounts)
    v2_ad_items: list[Any] = []
    try:
        ok_ads, ad_items, _ = _fetch_paginated_v2(
            f"{ZERNIO_API_BASE}/ad-accounts",
            headers,
            timeout=10,
            max_pages=10,
        )
        if ok_ads and ad_items:
            v2_ad_items = ad_items
    except Exception as exc:
        logger.debug(f"[ZERNIO] /v2/ad-accounts indisponível: {type(exc).__name__}")

    metaads_conns = [
        a for a in accounts
        if str(a.get("platform") or "").strip().lower() == "metaads" and str(a.get("id") or "").strip()
    ]
    v1_enrich_by_key: dict[tuple[str, str], dict[str, str]] = {}
    v1_fallback_items: list[dict[str, Any]] = []
    for mc in metaads_conns:
        mc_id = str(mc.get("id") or "").strip()
        try:
            r_v1_ads = requests.get(
                f"{ZERNIO_V1_API_BASE}/ads/accounts?accountId={mc_id}",
                headers=headers,
                timeout=8,
            )
            if r_v1_ads.status_code != 200:
                continue
            b_v1_ads = r_v1_ads.json()
            v1_list = b_v1_ads.get("accounts") if isinstance(b_v1_ads, dict) else b_v1_ads if isinstance(b_v1_ads, list) else []
            if not isinstance(v1_list, list):
                continue
            for item in v1_list:
                if not isinstance(item, dict):
                    continue
                nm = str(item.get("name") or item.get("displayName") or "").strip()
                bn = str(item.get("businessName") or item.get("business_name") or "").strip()
                meta_act_id = str(item.get("id") or item.get("adAccountId") or "").strip()
                biz_id = str(item.get("businessId") or item.get("business_id") or "").strip()
                v1_enrich_by_key[(nm.lower(), bn.lower())] = {
                    "meta_ad_account_id": meta_act_id,
                    "business_id": biz_id,
                    "connection_id": mc_id,
                }
                fallback_copy = dict(item)
                fallback_copy["_connection_id"] = mc_id
                v1_fallback_items.append(fallback_copy)
        except Exception as exc:
            logger.debug(f"[ZERNIO] /v1/ads/accounts indisponível para {mc_id}: {type(exc).__name__}")

    source_ad_items = v2_ad_items if v2_ad_items else v1_fallback_items
    default_metaads_id = str(metaads_conns[0].get("id") or "").strip() if len(metaads_conns) == 1 else ""

    ad_accounts: list[dict[str, Any]] = []
    bm_groups_map: dict[str, dict[str, Any]] = {}
    for item in source_ad_items:
        if not isinstance(item, dict):
            continue
        item_id = str(item.get("id") or item.get("_id") or "").strip()
        name = str(item.get("name") or item.get("displayName") or item_id).strip()
        raw_bm_name = str(item.get("businessName") or item.get("business_name") or "").strip()
        enrich = v1_enrich_by_key.get((name.lower(), raw_bm_name.lower()), {})

        meta_act_id = str(
            item.get("metaAdAccountId")
            or item.get("adAccountId")
            or enrich.get("meta_ad_account_id")
            or (item_id if item_id.startswith("act_") else "")
        ).strip()
        business_id = str(
            item.get("businessId")
            or item.get("business_id")
            or enrich.get("business_id")
            or ""
        ).strip()
        conn_id = str(item.get("_connection_id") or enrich.get("connection_id") or default_metaads_id).strip()
        business_name = raw_bm_name or "Sem BM vinculada"

        norm_ad = {
            "id": item_id,
            "meta_ad_account_id": meta_act_id,
            "name": name,
            "platform": str(item.get("platform") or "facebook").strip(),
            "business_id": business_id,
            "business_name": business_name,
            "status": str(item.get("status") or "").strip(),
            "currency": str(item.get("currency") or "").strip(),
            "connection_id": conn_id,
        }
        ad_accounts.append(norm_ad)

        group_key = business_id or business_name.lower()
        group = bm_groups_map.get(group_key)
        if group is None:
            group = {
                "business_id": business_id,
                "business_name": business_name,
                "ad_accounts": [],
            }
            bm_groups_map[group_key] = group
        group["ad_accounts"].append(norm_ad)

    business_managers: list[dict[str, Any]] = []
    for group in bm_groups_map.values():
        sorted_accs = sorted(group["ad_accounts"], key=lambda x: x["name"].lower())
        business_managers.append({
            "business_id": group["business_id"],
            "business_name": group["business_name"],
            "ad_accounts_count": len(sorted_accs),
            "ad_accounts": sorted_accs,
        })
    business_managers.sort(key=lambda bm: (-bm["ad_accounts_count"], bm["business_name"].lower()))

    return True, {
        "accounts": accounts,
        "pages": pages,
        "ad_accounts": ad_accounts,
        "business_managers": business_managers,
    }, ""


def list_page_lead_forms(
    api_key: str,
    account_id: str,
    page_id: str = "",
) -> tuple[bool, list[dict[str, Any]], str]:
    """Lista formulários de Lead Ads de uma Página vinculada a uma conta Zernio."""
    key = (api_key or "").strip()
    acc_id = (account_id or "").strip()
    clean_page_id = (page_id or "").strip()
    if not key:
        return False, [], "zernio_api_key_missing"
    if not acc_id:
        return False, [], "zernio_account_id_missing"

    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}
    base_params = {"pageId": clean_page_id} if clean_page_id else None
    try:
        ok, raw_forms, err = _fetch_paginated_v2(
            f"{ZERNIO_API_BASE}/accounts/{acc_id}/lead-forms",
            headers,
            base_params=base_params,
            timeout=15,
            max_pages=10,
        )
        if not ok:
            return False, [], err

        seen_ids: set[str] = set()
        forms: list[dict[str, Any]] = []
        for f in raw_forms:
            if not isinstance(f, dict):
                continue
            fid = str(f.get("id") or f.get("_id") or "").strip()
            if not fid or fid in seen_ids:
                continue
            seen_ids.add(fid)
            leads_count = f.get("leadsCount")
            forms.append({
                "id": fid,
                "name": str(f.get("name") or "").strip() or fid,
                "status": str(f.get("status") or "").strip().upper(),
                "page_id": clean_page_id,
                "leads_count": leads_count if isinstance(leads_count, int) else None,
            })

        forms.sort(key=lambda item: (0 if item["status"] == "ACTIVE" else 1, item["name"].lower()))
        return True, forms, ""
    except Exception as exc:
        logger.warning(f"[ZERNIO] Erro ao listar formulários da página: {type(exc).__name__}")
        return False, [], "request_failed"


def resolve_capi_transport(inst: dict[str, Any] | None) -> str:
    """Retorna o transporte CAPI exclusivo efetivo: 'disabled' | 'meta_manual' | 'zernio'."""
    if not inst:
        return "disabled"
    mode = (inst.get("zernio_capi_transport") or "").strip().lower()
    if mode == "disabled":
        return "disabled"
    if mode == "zernio":
        if inst.get("zernio_enabled") and (inst.get("zernio_api_key") or "").strip():
            return "zernio"
        return "disabled"
    return "meta_manual"


def resolve_stage_key(stage_key: str = "", event_name: str = "") -> str:
    s = (stage_key or "").strip().lower()
    if s in STAGE_TO_CAPI_EVENT:
        return s
    return _EVENT_NAME_TO_STAGE.get((event_name or "").strip(), "lead")


def build_zernio_tracking_event(
    stage_key: str,
    lead: dict[str, Any],
    *,
    event_name: str = "",
    value_brl: float | None = None,
    event_time: int | None = None,
) -> dict[str, Any]:
    resolved_stage = resolve_stage_key(stage_key, event_name)
    mapping = STAGE_TO_CAPI_EVENT[resolved_stage]
    out_event_name = mapping["eventName"]

    source_meta = lead.get("source_meta") or {}
    leadgen_id = str(lead.get("leadgen_id") or (source_meta.get("leadgen_id") if isinstance(source_meta, dict) else "") or "").strip()
    lead_id = str(lead.get("id") or "").strip()
    lead_ref = leadgen_id or lead_id or "unknown"

    user: dict[str, Any] = {}
    if leadgen_id:
        user["leadgenId"] = leadgen_id
    phone = normalize_br_phone(lead.get("telefone") or "")
    if phone:
        user["phone"] = phone
    email = str(lead.get("email") or "").strip().lower()
    if email and "@" in email:
        user["email"] = email
    nome = str(lead.get("nome") or "").strip()
    if nome:
        parts = nome.split(" ", 1)
        user["firstName"] = parts[0]
        if len(parts) > 1:
            user["lastName"] = parts[1]
    if lead_id:
        user["externalId"] = lead_id

    payload: dict[str, Any] = {
        "eventName": out_event_name,
        "eventId": f"{lead_ref}:{out_event_name}:{resolved_stage}",
        "eventTime": int(time.time()) if event_time is None else int(event_time),
        "user": user,
    }
    if mapping["requiresValue"]:
        val = _parse_brl_value(value_brl if value_brl is not None else lead.get("valor_estimado"))
        payload["value"] = val if val > 0 else 0.0
        payload["currency"] = "BRL"
    return payload


def send_zernio_capi_event(
    api_key: str,
    stage_key: str,
    lead: dict[str, Any],
    *,
    event_name: str = "",
    value_brl: float | None = None,
) -> tuple[bool, str]:
    key = (api_key or "").strip()
    if not key:
        return False, "zernio_api_key_missing"
    payload = build_zernio_tracking_event(stage_key, lead, event_name=event_name, value_brl=value_brl)
    if not payload["user"]:
        return False, "zernio_capi_missing_match_data"
    try:
        resp = requests.post(
            f"{ZERNIO_API_BASE}/tracking/events",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json=payload,
            timeout=15,
        )
        if 200 <= resp.status_code < 300:
            return True, ""
        return False, f"http_{resp.status_code}"
    except Exception as exc:
        logger.warning(f"[ZERNIO-CAPI] Erro ao enviar evento '{payload['eventName']}': {type(exc).__name__}")
        return False, "request_failed"
