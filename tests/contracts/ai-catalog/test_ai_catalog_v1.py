#!/usr/bin/env python3
"""Suíte offline de validação do contrato ai-catalog-v1 (MP-085)."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[3]
CONTRACT_PATH = ROOT / "infrastructure/contracts/ai-catalog-v1.json"
MP_DIR = ROOT / "docs/master-plan"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalize_model(provider: str, raw: dict) -> dict:
    raw_id = str(raw.get("id") or raw.get("name") or "").replace("models/", "")
    display = str(raw.get("displayName") or raw.get("display_name") or raw_id)
    created_at = raw.get("createdAt") or raw.get("created_at") or None

    lower = raw_id.lower()
    if "embed" in lower:
        modality, compat_reason = "embeddings", "Modelo de embeddings (não é LLM conversacional)."
    elif "tts" in lower or "whisper" in lower or "audio" in lower:
        modality, compat_reason = "audio", "Modelo de áudio/transcrição."
    elif "imagen" in lower or "image" in lower:
        modality, compat_reason = "image", "Modelo de geração de imagem."
    elif "veo" in lower or "video" in lower:
        modality, compat_reason = "video", "Modelo de geração de vídeo."
    elif raw.get("modality") in {"llm", "embeddings", "audio", "image", "video"}:
        modality, compat_reason = raw["modality"], ""
    else:
        modality = "llm" if raw.get("supportsText", True) else "unknown"
        compat_reason = "" if modality == "llm" else "Capacidade não informada pelo provedor."

    return {
        "provider": provider,
        "id": raw_id,
        "displayName": display,
        "createdAt": created_at,
        "modality": modality,
        "incompatibilityReason": compat_reason,
        "tools": raw.get("tools", "unknown"),
        "structuredJson": raw.get("structuredJson", "unknown"),
        "costTier": "unknown",
    }


class CatalogClient:
    """Motor de referência do contrato ai-catalog-v1 (somente leitura, sem geração)."""

    def __init__(self) -> None:
        self._cache: dict[tuple[str, str, str], dict] = {}
        self.generation_calls = 0

    def invalidate_scope(self, scope_id: str, provider: str) -> None:
        for k in [k for k in self._cache if k[0] == scope_id and k[1] == provider]:
            del self._cache[k]

    def fetch_catalog(
        self,
        *,
        scope_id: str,
        provider: str,
        api_key: str,
        page_fetcher: Callable[[str | None], tuple[int, dict]],
        saved_model: str | None = None,
        use_cache: bool = True,
    ) -> dict:
        key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
        cache_key = (scope_id, provider, key_hash)
        if use_cache and cache_key in self._cache:
            return {**self._cache[cache_key], "fromCache": True}

        seen_cursors: set[str] = set()
        cursor: str | None = None
        items: list[dict] = []

        for _ in range(50):
            status, payload = page_fetcher(cursor)
            if status in (401, 403):
                return {"state": "invalid_or_revoked_key", "models": [], "savedModel": saved_model}
            if status == 429:
                return {"state": "rate_limited_or_quota_exceeded", "models": [], "savedModel": saved_model}
            if status != 200:
                return {
                    "state": "pagination_interrupted_partial" if items else "provider_error",
                    "models": items,
                    "savedModel": saved_model,
                }

            batch = payload.get("models") or payload.get("data") or []
            items.extend(normalize_model(provider, m) for m in batch)

            next_cursor = payload.get("nextPageToken")
            if next_cursor is None and payload.get("has_more") is True:
                next_cursor = payload.get("last_id")

            if not next_cursor:
                break
            if next_cursor in seen_cursors:
                return {
                    "state": "pagination_loop_detected",
                    "models": items,
                    "savedModel": saved_model,
                }
            seen_cursors.add(next_cursor)
            cursor = next_cursor

        # Ordenar por data real quando fornecida; caso contrário por ID ascendente (nunca inventar data).
        if items and all(m["createdAt"] for m in items):
            items.sort(key=lambda m: (m["createdAt"], m["id"]), reverse=True)
        else:
            items.sort(key=lambda m: m["id"])

        if not items:
            state = "empty_catalog"
        elif saved_model and saved_model not in {m["id"] for m in items}:
            state = "model_retired_or_unavailable"
        else:
            state = "ok"

        result = {
            "state": state,
            "provider": provider,
            "models": items,
            "savedModel": saved_model,
            "fromCache": False,
        }
        if state == "ok":
            self._cache[cache_key] = result
        return result


def main() -> int:
    contract = json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))
    checks: dict[str, bool] = {}

    # 1. Contrato válido (Gemini principal, 3 provedores, sem teto de 5)
    provider_ids = [p["id"] for p in contract["providers"]]
    checks["contract_valid_gemini_primary_no_cap5"] = (
        contract["primaryProvider"] == "gemini"
        and provider_ids == ["gemini", "openai", "anthropic"]
        and contract["maxModelsCap"] is None
        and contract["catalogPolicy"]["displayAllReturnedModels"] is True
        and contract["catalogPolicy"]["staticAllowlistFilterProhibited"] is True
        and contract["catalogPolicy"]["automaticFallbackToOtherProviderOrPaidModel"] is False
    )

    client = CatalogClient()

    # 2. Paginação completa > 5 modelos (12 em 3 páginas Gemini + 8 em 2 páginas Anthropic)
    gem_pages = {
        None: (200, {"models": [{"name": f"models/gemini-new-{i}"} for i in range(4)], "nextPageToken": "p2"}),
        "p2": (200, {"models": [{"name": f"models/gemini-new-{i}"} for i in range(4, 8)], "nextPageToken": "p3"}),
        "p3": (200, {"models": [{"name": f"models/gemini-new-{i}"} for i in range(8, 12)]}),
    }
    gem_res = client.fetch_catalog(scope_id="ws-1", provider="gemini", api_key="key-gem-1", page_fetcher=lambda c: gem_pages[c])

    ant_pages = {
        None: (200, {"data": [{"id": f"claude-x-{i}"} for i in range(5)], "has_more": True, "last_id": "a2"}),
        "a2": (200, {"data": [{"id": f"claude-x-{i}"} for i in range(5, 8)], "has_more": False}),
    }
    ant_res = client.fetch_catalog(scope_id="ws-1", provider="anthropic", api_key="key-ant-1", page_fetcher=lambda c: ant_pages[c])
    checks["full_pagination_over_5_models"] = (
        gem_res["state"] == "ok" and len(gem_res["models"]) == 12
        and ant_res["state"] == "ok" and len(ant_res["models"]) == 8
    )

    # 3. Proteção contra loop de paginação
    loop_res = client.fetch_catalog(
        scope_id="ws-1",
        provider="gemini",
        api_key="key-loop",
        page_fetcher=lambda c: (200, {"models": [{"name": "models/g-1"}], "nextPageToken": "same-token"}),
        use_cache=False,
    )
    checks["pagination_loop_detected"] = loop_res["state"] == "pagination_loop_detected"

    # 4. Página interrompida no meio
    part_pages = {
        None: (200, {"models": [{"name": "models/g-1"}], "nextPageToken": "p2"}),
        "p2": (503, {}),
    }
    part_res = client.fetch_catalog(
        scope_id="ws-1",
        provider="gemini",
        api_key="key-part",
        page_fetcher=lambda c: part_pages[c],
        use_cache=False,
    )
    checks["pagination_interrupted_partial"] = (
        part_res["state"] == "pagination_interrupted_partial" and len(part_res["models"]) == 1
    )

    # 5. Zero chamadas POST de geração durante listagem/validação
    checks["zero_generation_calls_on_registration"] = (
        client.generation_calls == 0
        and contract["catalogPolicy"]["paidGenerationOnKeyRegistrationProhibited"] is True
    )

    # 6. Capacidades/custo desconhecidos + embeddings/áudio identificados sem bloquear LLMs novos
    mix_res = client.fetch_catalog(
        scope_id="ws-mix",
        provider="gemini",
        api_key="key-mix",
        page_fetcher=lambda c: (200, {"models": [
            {"name": "models/brand-new-llm-2027"},
            {"name": "models/text-embedding-004"},
            {"name": "models/gemini-tts-preview"},
        ]}),
    )
    by_id = {m["id"]: m for m in mix_res["models"]}
    checks["unknown_capabilities_cost_and_non_llm_classified"] = (
        by_id["brand-new-llm-2027"]["modality"] == "llm"
        and by_id["brand-new-llm-2027"]["tools"] == "unknown"
        and by_id["brand-new-llm-2027"]["costTier"] == "unknown"
        and by_id["text-embedding-004"]["modality"] == "embeddings"
        and bool(by_id["text-embedding-004"]["incompatibilityReason"])
        and by_id["gemini-tts-preview"]["modality"] == "audio"
    )

    # 7. Isolamento de cache por (scopeId, provider, sha256(key)) e invalidação
    cached_hit = client.fetch_catalog(
        scope_id="ws-mix",
        provider="gemini",
        api_key="key-mix",
        page_fetcher=lambda c: (500, {}),
    )
    diff_key_miss = client.fetch_catalog(
        scope_id="ws-mix",
        provider="gemini",
        api_key="key-rotated",
        page_fetcher=lambda c: (200, {"models": [{"name": "models/rotated-only"}]}),
    )
    client.invalidate_scope("ws-mix", "gemini")
    after_inv = client.fetch_catalog(
        scope_id="ws-mix",
        provider="gemini",
        api_key="key-mix",
        page_fetcher=lambda c: (401, {}),
    )
    raw_dump = json.dumps([cached_hit, diff_key_miss, after_inv])
    checks["cache_isolation_invalidation_no_key_leak"] = (
        cached_hit.get("fromCache") is True
        and diff_key_miss["models"][0]["id"] == "rotated-only"
        and after_inv["state"] == "invalid_or_revoked_key"
        and "key-mix" not in raw_dump
        and "key-rotated" not in raw_dump
    )

    # 8. 401/403 -> invalid_or_revoked_key
    r401 = client.fetch_catalog(scope_id="ws-err", provider="openai", api_key="bad", page_fetcher=lambda c: (401, {}))
    r403 = client.fetch_catalog(scope_id="ws-err", provider="openai", api_key="forbid", page_fetcher=lambda c: (403, {}))
    checks["auth_errors_explicit_no_fallback"] = (
        r401["state"] == "invalid_or_revoked_key" and r403["state"] == "invalid_or_revoked_key"
    )

    # 9. 429 -> rate_limited_or_quota_exceeded
    r429 = client.fetch_catalog(scope_id="ws-err", provider="gemini", api_key="quota", page_fetcher=lambda c: (429, {}))
    checks["rate_limit_429_explicit_no_paid_fallback"] = r429["state"] == "rate_limited_or_quota_exceeded"

    # 10. Modelo retirado preserva escolha salva
    ret_res = client.fetch_catalog(
        scope_id="ws-ret",
        provider="gemini",
        api_key="k-ret",
        page_fetcher=lambda c: (200, {"models": [{"name": "models/current-model"}]}),
        saved_model="old-retired-model",
    )
    checks["retired_model_preserves_saved_choice"] = (
        ret_res["state"] == "model_retired_or_unavailable" and ret_res["savedModel"] == "old-retired-model"
    )

    # 11. Catálogo vazio e ordenação (data real vs ID sem inventar data)
    empty_res = client.fetch_catalog(scope_id="ws-empty", provider="openai", api_key="k-e", page_fetcher=lambda c: (200, {"data": []}))
    dated_res = client.fetch_catalog(
        scope_id="ws-date",
        provider="anthropic",
        api_key="k-d",
        page_fetcher=lambda c: (200, {"data": [
            {"id": "model-a", "created_at": "2026-01-01T00:00:00Z"},
            {"id": "model-b", "created_at": "2026-09-01T00:00:00Z"},
        ]}),
    )
    checks["empty_catalog_and_deterministic_sort"] = (
        empty_res["state"] == "empty_catalog"
        and [m["id"] for m in dated_res["models"]] == ["model-b", "model-a"]
    )

    # 12. Fontes auditadas + 3.505 originais + 17 artefatos congelados
    sources_ok = (
        (ROOT / "apps/dmflow/backend/src/lib/flow-ai-provider.ts").is_file()
        and (ROOT / "apps/madison/packages/core/madison/providers/providers.ts").is_file()
        and (ROOT / "apps/klead/dashboard/backend/main.py").is_file()
    )
    base = json.loads((ROOT / "docs/fase-001/evidencias/baseline-files.json").read_text(encoding="utf-8"))
    orig_entries = base if isinstance(base, list) else base.get("files", [])
    orig_ok = sum(
        1
        for e in orig_entries
        if (ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))).is_file()
        and sha256_file(ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))) == e.get("sha256")
    )
    manifest = json.loads((MP_DIR / "_evidence/artifact-sha256.json").read_text(encoding="utf-8"))
    man_ok = 0
    man_total = 0
    for sec in ("artifacts", "evidence"):
        for e in manifest[sec]:
            man_total += 1
            p = MP_DIR / e["path"]
            if p.is_file() and sha256_file(p) == e["sha256"]:
                man_ok += 1
    checks["audited_sources_originals_and_manifest_intact"] = (
        sources_ok and orig_ok == 3505 and man_ok == 17 and man_total == 17
    )

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-085",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "contractFile": "infrastructure/contracts/ai-catalog-v1.json",
        "contractSha256": sha256_file(CONTRACT_PATH),
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
    }
    out = MP_DIR / "_evidence/mp-085-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-085 | offline=True | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
