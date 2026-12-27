"""Versão única da Graph API e consultas de criativos compatíveis com v27."""

import json
import logging
from urllib.parse import quote, urlencode

import requests

META_API_VERSION = "v27.0"
META_BASE_URL = f"https://graph.facebook.com/{META_API_VERSION}"
OAUTH_DIALOG_URL = f"https://www.facebook.com/{META_API_VERSION}/dialog/oauth"

logger = logging.getLogger("klead.meta_graph")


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
