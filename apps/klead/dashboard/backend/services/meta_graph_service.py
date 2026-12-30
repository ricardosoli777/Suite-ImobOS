"""Versão única da Graph API e consultas de criativos compatíveis com v27."""

import copy
import hashlib
import json
import logging
import threading
import time
from urllib.parse import quote, urlencode

import requests

META_API_VERSION = "v27.0"
META_BASE_URL = f"https://graph.facebook.com/{META_API_VERSION}"
OAUTH_DIALOG_URL = f"https://www.facebook.com/{META_API_VERSION}/dialog/oauth"

logger = logging.getLogger("klead.meta_graph")

_AD_ACCOUNTS_CACHE_TTL_SECONDS = 300
_AD_ACCOUNTS_MAX_PAGES = 10
_ad_accounts_cache: dict[tuple[str, str], tuple[float, list[dict], set[str]]] = {}
_ad_accounts_cache_lock = threading.Lock()


def clear_ad_accounts_cache() -> None:
    """Limpa o cache em memória de BMs/contas de anúncio (útil em testes)."""
    with _ad_accounts_cache_lock:
        _ad_accounts_cache.clear()


def _normalize_act_id(raw_id: str) -> str:
    value = (raw_id or "").strip()
    if not value:
        return ""
    return value if value.startswith("act_") else f"act_{value}"


def fetch_ad_creatives(ad_ids: list[str], token: str) -> dict:
    """Consulta até 50 anúncios via batch síncrono, tolerando falhas por item.

    Preserva o limite anterior do dashboard e não usa o parâmetro legado ids.
    Falha de um criativo não impede a exibição das métricas dos demais.
    """
    selected = list(dict.fromkeys(str(ad_id) for ad_id in ad_ids if ad_id))[:50]
    if not selected or not token:
        return {}
    fields = "id,creative{thumbnail_url,body,title,image_url,object_type,video_id}"
    batch = [
        {
            "method": "GET",
            "relative_url": f"{META_API_VERSION}/{quote(ad_id, safe='')}?{urlencode({'fields': fields})}",
        }
        for ad_id in selected
    ]
    try:
        response = requests.post(
            f"{META_BASE_URL}/",
            data={"access_token": token, "include_headers": "false", "batch": json.dumps(batch)},
            timeout=15,
        )
        if response.status_code != 200:
            logger.warning("[META-CREATIVES] Batch falhou: HTTP %s", response.status_code)
            return {}
        results = response.json()
        if not isinstance(results, list):
            logger.warning("[META-CREATIVES] Resposta de batch inválida")
            return {}
    except (requests.RequestException, ValueError):
        # Não registrar exceção/URL/corpo: podem conter token ou dados do anúncio.
        logger.warning("[META-CREATIVES] Falha de transporte ou JSON no batch")
        return {}

    creatives = {}
    for ad_id, result in zip(selected, results):
        if not isinstance(result, dict) or result.get("code") != 200:
            logger.warning("[META-CREATIVES] Item indisponível no batch")
            continue
        try:
            body = json.loads(result.get("body", ""))
        except (ValueError, TypeError):
            continue
        if isinstance(body, dict) and isinstance(body.get("creative"), dict):
            creatives[ad_id] = body
    return creatives


def fetch_ad_accounts_tree(token: str) -> tuple[bool, list[dict], set[str], str]:
    """Lista todas as contas de anúncio acessíveis pelo meta_token agrupadas por BM."""
    clean_token = (token or "").strip()
    if not clean_token:
        return False, [], set(), "token_missing"

    headers = {"Authorization": f"Bearer {clean_token}"}
    biz_map: dict[str, dict] = {}
    allowed_ids: set[str] = set()
    cursor = ""

    for _ in range(_AD_ACCOUNTS_MAX_PAGES):
        params: dict[str, str | int] = {
            "fields": "id,account_id,name,account_status,currency,business{id,name}",
            "limit": 100,
        }
        if cursor:
            params["after"] = cursor
        try:
            response = requests.get(
                f"{META_BASE_URL}/me/adaccounts",
                headers=headers,
                params=params,
                timeout=15,
            )
        except requests.RequestException:
            logger.warning("[META-ADS] Falha de transporte ao listar contas")
            return False, [], set(), "request_error"

        if response.status_code != 200:
            logger.warning("[META-ADS] Falha ao listar contas: HTTP %s", response.status_code)
            return False, [], set(), f"http_{response.status_code}"

        try:
            body = response.json()
        except ValueError:
            logger.warning("[META-ADS] Falha de JSON ao listar contas")
            return False, [], set(), "request_error"

        if not isinstance(body, dict):
            logger.warning("[META-ADS] Resposta inválida ao listar contas")
            return False, [], set(), "request_error"

        data = body.get("data")
        if isinstance(data, list):
            for item in data:
                if not isinstance(item, dict):
                    continue
                act_id = _normalize_act_id(str(item.get("id") or item.get("account_id") or ""))
                if not act_id or act_id in allowed_ids:
                    continue
                account_id = str(item.get("account_id") or act_id.removeprefix("act_")).strip()
                name = str(item.get("name") or account_id or act_id).strip()
                biz = item.get("business") if isinstance(item.get("business"), dict) else {}
                biz_id = str(biz.get("id") or "personal").strip()
                biz_name = str(biz.get("name") or "Conta pessoal").strip()
                group = biz_map.get(biz_id)
                if group is None:
                    group = {"id": biz_id, "name": biz_name, "ad_accounts": []}
                    biz_map[biz_id] = group
                group["ad_accounts"].append({
                    "id": act_id,
                    "account_id": account_id,
                    "name": name,
                    "status": str(item.get("account_status") or ""),
                })
                allowed_ids.add(act_id)

        paging = body.get("paging") if isinstance(body.get("paging"), dict) else {}
        cursors = paging.get("cursors") if isinstance(paging.get("cursors"), dict) else {}
        after = str(cursors.get("after") or "").strip()
        if not after or not paging.get("next"):
            break
        cursor = after

    businesses = list(biz_map.values())
    for group in businesses:
        group["ad_accounts"].sort(key=lambda acc: acc["name"].lower())
    businesses.sort(key=lambda b: (b["id"] == "personal", b["name"].lower()))
    return True, businesses, allowed_ids, ""


def get_cached_ad_accounts_tree(
    instance_id: str,
    token: str,
    force_refresh: bool = False,
) -> tuple[bool, list[dict], set[str], str]:
    """Versão com cache curto em memória da árvore BM → contas por instância + hash do token."""
    clean_token = (token or "").strip()
    if not clean_token:
        return False, [], set(), "token_missing"

    token_sig = hashlib.sha256(clean_token.encode("utf-8")).hexdigest()[:16]
    cache_key = (instance_id, token_sig)
    now = time.monotonic()

    if not force_refresh:
        with _ad_accounts_cache_lock:
            cached = _ad_accounts_cache.get(cache_key)
            if cached and now < cached[0]:
                return True, copy.deepcopy(cached[1]), set(cached[2]), ""

    ok, businesses, allowed_ids, err = fetch_ad_accounts_tree(clean_token)
    if ok:
        with _ad_accounts_cache_lock:
            _ad_accounts_cache[cache_key] = (
                time.monotonic() + _AD_ACCOUNTS_CACHE_TTL_SECONDS,
                copy.deepcopy(businesses),
                set(allowed_ids),
            )
    return ok, businesses, allowed_ids, err


def fetch_account_campaigns(ad_account: str, token: str) -> tuple[bool, list[dict], str]:
    """Lista todas as campanhas de uma conta de anúncio (incluindo pausadas e sem entrega)."""
    act_id = _normalize_act_id(ad_account)
    clean_token = (token or "").strip()
    if not act_id or not clean_token:
        return False, [], "missing_params"

    try:
        response = requests.get(
            f"{META_BASE_URL}/{quote(act_id, safe='')}/campaigns",
            headers={"Authorization": f"Bearer {clean_token}"},
            params={
                "fields": "id,name,status,effective_status,objective,daily_budget",
                "limit": 200,
            },
            timeout=15,
        )
    except requests.RequestException:
        logger.warning("[META-ADS] Falha de transporte ao listar campanhas")
        return False, [], "request_error"

    if response.status_code != 200:
        logger.warning("[META-ADS] Falha ao listar campanhas: HTTP %s", response.status_code)
        return False, [], f"http_{response.status_code}"

    try:
        body = response.json()
    except ValueError:
        logger.warning("[META-ADS] Falha de JSON ao listar campanhas")
        return False, [], "request_error"

    if not isinstance(body, dict) or not isinstance(body.get("data"), list):
        return False, [], "request_error"

    campaigns: list[dict] = []
    for c in body["data"]:
        if not isinstance(c, dict):
            continue
        raw_budget = c.get("daily_budget")
        daily_budget = None
        if raw_budget not in (None, ""):
            try:
                daily_budget = round(float(raw_budget) / 100, 2)
            except (ValueError, TypeError):
                daily_budget = None
        status = str(c.get("status") or "")
        campaigns.append({
            "id": str(c.get("id") or ""),
            "name": str(c.get("name") or ""),
            "status": status,
            "effective_status": str(c.get("effective_status") or status),
            "objective": str(c.get("objective") or ""),
            "daily_budget": daily_budget,
        })
    return True, campaigns, ""
