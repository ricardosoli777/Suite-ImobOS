"""
Catálogo dinâmico completo de modelos de IA — KLEAD (MP-089 / ai-catalog-v1 / MP-085).

Regras:
- GET /models apenas (zero chamadas POST de geração ao listar ou validar).
- Paginação completa para Gemini (pageToken), Anthropic (after_id/has_more) e OpenAI (after/has_more),
  além de Groq preservado como provedor histórico.
- Nenhum teto nominal de modelos; nenhum filtro por lista fixa bloqueante.
- Cache isolado por (scope_id, provider, sha256(api_key)) e remoção imediata em 401/403.
- Nunca expõe ou registra chaves brutas em logs, cache ou respostas.
- Sem fallback automático para outro provedor ou modelo pago.
"""

from __future__ import annotations

import hashlib
import json
import re
import threading
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote

import requests

SCHEMA_VERSION = "1.0.0"
PRIMARY_PROVIDER = "gemini"
SUPPORTED_PROVIDERS = ("gemini", "openai", "anthropic", "groq")
PROVIDER_DEFAULT_MODELS: dict[str, str] = {
    "gemini": "gemini-3.8-flash",
    "openai": "gpt-4o-mini",
    "anthropic": "claude-sonnet-4-20250514",
    "groq": "openai/gpt-oss-120b",
}

MODEL_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$")
MAX_PAGES_GUARD = 50
DEFAULT_PAGE_SIZE = 100
MAX_PAGE_BYTES = 2 * 1024 * 1024
CATALOG_CACHE_TTL_SECONDS = 300
REQUEST_TIMEOUT_SECONDS = 15

_cache_lock = threading.Lock()
_catalog_cache: dict[str, tuple[float, dict[str, Any]]] = {}

_EMBEDDING_RE = re.compile(r"embedding|text-embedding|embed-|babbage-002|davinci-002|^aqa$")
_IMAGE_RE = re.compile(r"imagen|dall-e|gpt-image|image-generation")
_VIDEO_RE = re.compile(r"^veo\b|veo-|sora")
_AUDIO_RE = re.compile(r"whisper|tts|transcribe|lyria|moderation|audio-preview")


def is_valid_model_id(model_id: str) -> bool:
    if not isinstance(model_id, str):
        return False
    return bool(MODEL_ID_PATTERN.match(model_id.strip()))


def clear_catalog_cache() -> None:
    with _cache_lock:
        _catalog_cache.clear()


def _cache_key(provider: str, api_key: str, scope_id: str = "global") -> str:
    key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
    return f"{scope_id}:{provider}:{key_hash}"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _failure_result(provider: str, status: str, pages_fetched: int, error: str) -> dict[str, Any]:
    return {
        "schemaVersion": SCHEMA_VERSION,
        "provider": provider,
        "status": status,
        "models": [],
        "items": [],
        "totalCount": 0,
        "compatibleCount": 0,
        "pagesFetched": pages_fetched,
        "fetchedAt": _now_iso(),
        "cacheHit": False,
        "error": error,
    }


def _build_page_url(provider: str, cursor: str | None) -> str:
    if provider == "gemini":
        base = f"https://generativelanguage.googleapis.com/v1beta/models?pageSize={DEFAULT_PAGE_SIZE}"
        return f"{base}&pageToken={quote(cursor, safe='')}" if cursor else base
    if provider == "anthropic":
        base = f"https://api.anthropic.com/v1/models?limit={DEFAULT_PAGE_SIZE}"
        return f"{base}&after_id={quote(cursor, safe='')}" if cursor else base
    if provider == "groq":
        return "https://api.groq.com/openai/v1/models"
    base = "https://api.openai.com/v1/models"
    return f"{base}?after={quote(cursor, safe='')}" if cursor else base


def _build_headers(provider: str, api_key: str) -> dict[str, str]:
    if provider == "gemini":
        return {"x-goog-api-key": api_key}
    if provider == "anthropic":
        return {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
    return {"Authorization": f"Bearer {api_key}"}


def _extract_next_cursor(provider: str, data: dict[str, Any], raw_items: list[dict[str, Any]]) -> str | None:
    if provider == "gemini":
        token = data.get("nextPageToken")
        return token.strip() if isinstance(token, str) and token.strip() else None
    if provider == "groq":
        return None
    if data.get("has_more") is True:
        last_id = data.get("last_id")
        if isinstance(last_id, str) and last_id.strip():
            return last_id.strip()
        if raw_items:
            tail = raw_items[-1].get("id")
            if isinstance(tail, str) and tail.strip():
                return tail.strip()
    return None


def _extract_created_at(provider: str, raw: dict[str, Any]) -> str | None:
    if provider in ("openai", "groq"):
        created = raw.get("created")
        if isinstance(created, (int, float)) and not isinstance(created, bool):
            try:
                return datetime.fromtimestamp(created, tz=timezone.utc).isoformat().replace("+00:00", "Z")
            except (OverflowError, OSError, ValueError):
                return None
    if provider == "anthropic":
        created_at = raw.get("created_at")
        if isinstance(created_at, str) and created_at.strip():
            try:
                datetime.fromisoformat(created_at.replace("Z", "+00:00"))
                return created_at.strip()
            except ValueError:
                return None
    # Nunca inferir data a partir do nome do modelo.
    return None


def _detect_non_llm(model_id: str) -> tuple[str, str] | None:
    lower = model_id.lower()
    if _EMBEDDING_RE.search(lower):
        return "embeddings", "Modelo de embeddings (incompatível com chat SDR)."
    if _IMAGE_RE.search(lower):
        return "image", "Modelo de geração de imagem (incompatível com chat SDR)."
    if _VIDEO_RE.search(lower):
        return "video", "Modelo de geração de vídeo (incompatível com chat SDR)."
    if _AUDIO_RE.search(lower):
        return "audio", "Modelo de áudio/transcrição/moderação (incompatível com chat SDR)."
    return None


def _classify_model(provider: str, raw: dict[str, Any]) -> dict[str, Any] | None:
    raw_id = raw.get("id") if isinstance(raw.get("id"), str) else raw.get("name")
    if not isinstance(raw_id, str):
        return None
    model_id = re.sub(r"^models/", "", raw_id).strip()
    if not model_id or not is_valid_model_id(model_id):
        return None

    display_name = raw.get("displayName") or raw.get("display_name") or model_id
    if not isinstance(display_name, str) or not display_name.strip():
        display_name = model_id
    else:
        display_name = display_name.strip()

    created_at = _extract_created_at(provider, raw)
    modality = "llm"
    compatible = True
    incompatibility_reason: str | None = None

    methods = raw.get("supportedGenerationMethods")
    if provider == "gemini" and isinstance(methods, list):
        method_names = [str(m) for m in methods]
        if "generateContent" not in method_names:
            compatible = False
            if "embedContent" in method_names or "embedText" in method_names:
                modality = "embeddings"
                incompatibility_reason = "Modelo de embeddings (não suporta generateContent)."
            else:
                detected = _detect_non_llm(model_id)
                if detected:
                    modality, incompatibility_reason = detected
                else:
                    modality = "unknown"
                    incompatibility_reason = "Modelo não suporta generateContent."

    if compatible:
        detected = _detect_non_llm(model_id)
        if detected:
            modality, incompatibility_reason = detected
            compatible = False

    return {
        "id": model_id,
        "provider": provider,
        "displayName": display_name,
        "modality": modality,
        "compatible": compatible,
        "incompatibilityReason": incompatibility_reason,
        "createdAt": created_at,
        "capabilities": {
            "textGeneration": "supported" if compatible else "unsupported",
            "structuredJson": "unknown" if compatible else "unsupported",
        },
        "costTier": "unknown",
    }


def _sort_items(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    def _parse_ts(value: str | None) -> float | None:
        if not value:
            return None
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
        except ValueError:
            return None

    has_any_ts = any(_parse_ts(item.get("createdAt")) is not None for item in items)
    if has_any_ts:
        def _key(item: dict[str, Any]) -> tuple[int, float, str]:
            ts = _parse_ts(item.get("createdAt"))
            if ts is not None:
                return (0, -ts, item["id"])
            return (1, 0.0, item["id"])
        return sorted(items, key=_key)
    return sorted(items, key=lambda item: item["id"])


def _read_bounded_json(response: Any) -> dict[str, Any]:
    raw_bytes: bytes
    if hasattr(response, "content") and isinstance(response.content, (bytes, bytearray)):
        if len(response.content) > MAX_PAGE_BYTES:
            raise ValueError("response_too_large")
        raw_bytes = bytes(response.content)
    else:
        chunks: list[bytes] = []
        size = 0
        for chunk in response.iter_content(chunk_size=65536):
            if not chunk:
                continue
            size += len(chunk)
            if size > MAX_PAGE_BYTES:
                raise ValueError("response_too_large")
            chunks.append(chunk)
        raw_bytes = b"".join(chunks)

    parsed = json.loads(raw_bytes.decode("utf-8"))
    if not isinstance(parsed, dict):
        raise ValueError("invalid_json_root")
    return parsed


def fetch_provider_catalog(
    provider: str,
    api_key: str,
    scope_id: str = "global",
    bypass_cache: bool = False,
) -> dict[str, Any]:
    normalized = (provider or "").strip().lower()
    if normalized not in SUPPORTED_PROVIDERS:
        raise ValueError(f"Provedor inválido: {provider}")

    clean_key = (api_key or "").strip()
    if not clean_key:
        return _failure_result(
            normalized,
            "missing_key",
            0,
            "Configure a chave de API do provedor antes de atualizar o catálogo de modelos.",
        )

    cache_id = _cache_key(normalized, clean_key, scope_id)
    now = time.time()
    if not bypass_cache:
        with _cache_lock:
            entry = _catalog_cache.get(cache_id)
            if entry and entry[0] > now:
                hit = dict(entry[1])
                hit["cacheHit"] = True
                return hit
            if entry:
                _catalog_cache.pop(cache_id, None)

    seen_cursors: set[str] = set()
    by_id: dict[str, dict[str, Any]] = {}
    cursor: str | None = None
    pages_fetched = 0

    while True:
        url = _build_page_url(normalized, cursor)
        try:
            response = requests.get(
                url,
                headers=_build_headers(normalized, clean_key),
                timeout=REQUEST_TIMEOUT_SECONDS,
                allow_redirects=False,
            )
        except Exception:
            if pages_fetched >= 1:
                return _failure_result(
                    normalized,
                    "pagination_interrupted_partial",
                    pages_fetched,
                    f"A listagem de modelos foi interrompida após {pages_fetched} página(s); o catálogo parcial não foi aplicado.",
                )
            return _failure_result(
                normalized,
                "pagination_interrupted_partial",
                0,
                "Não foi possível acessar o catálogo do provedor agora. Tente novamente.",
            )

        status_code = int(getattr(response, "status_code", 0))
        if status_code in (401, 403) or (normalized == "gemini" and status_code == 400):
            with _cache_lock:
                _catalog_cache.pop(cache_id, None)
            return _failure_result(
                normalized,
                "invalid_or_revoked_key",
                pages_fetched,
                "A chave informada foi recusada ou não tem acesso ao catálogo. Nenhum outro provedor foi ativado.",
            )

        if status_code == 429:
            return _failure_result(
                normalized,
                "rate_limited_or_quota_exceeded",
                pages_fetched,
                "Limite de requisições ou cota do provedor atingido (HTTP 429). Nenhum fallback pago foi ativado.",
            )

        if status_code < 200 or status_code >= 300:
            if pages_fetched >= 1:
                return _failure_result(
                    normalized,
                    "pagination_interrupted_partial",
                    pages_fetched,
                    f"A listagem foi interrompida na página {pages_fetched + 1} (HTTP {status_code}); catálogo parcial não aplicado.",
                )
            return _failure_result(
                normalized,
                "pagination_interrupted_partial",
                0,
                f"O provedor recusou a consulta de modelos (HTTP {status_code}).",
            )

        try:
            data = _read_bounded_json(response)
        except Exception:
            return _failure_result(
                normalized,
                "pagination_interrupted_partial",
                pages_fetched,
                (
                    f"Resposta inválida após {pages_fetched} página(s); catálogo parcial não aplicado."
                    if pages_fetched >= 1
                    else "Resposta inválida ao consultar o catálogo de modelos."
                ),
            )

        pages_fetched += 1
        raw_list = data.get("models") if normalized == "gemini" else data.get("data")
        raw_items = [item for item in (raw_list or []) if isinstance(item, dict)] if isinstance(raw_list, list) else []

        for raw_item in raw_items:
            classified = _classify_model(normalized, raw_item)
            if classified and classified["id"] not in by_id:
                by_id[classified["id"]] = classified

        next_cursor = _extract_next_cursor(normalized, data, raw_items)
        if not next_cursor:
            break

        if next_cursor in seen_cursors or pages_fetched >= MAX_PAGES_GUARD:
            return _failure_result(
                normalized,
                "pagination_loop_detected",
                pages_fetched,
                "Loop de paginação detectado ao listar modelos do provedor.",
            )
        seen_cursors.add(next_cursor)
        cursor = next_cursor

    items = _sort_items(list(by_id.values()))
    models = [item["id"] for item in items if item["compatible"]]
    result: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "provider": normalized,
        "status": "empty_catalog" if not items else "ok",
        "models": models,
        "items": items,
        "totalCount": len(items),
        "compatibleCount": len(models),
        "pagesFetched": pages_fetched,
        "fetchedAt": _now_iso(),
        "cacheHit": False,
    }
    with _cache_lock:
        _catalog_cache[cache_id] = (time.time() + CATALOG_CACHE_TTL_SECONDS, dict(result))
    return result
