"""Geração determinística e aprovação por hash do plano de instalação (MP-070)."""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from installer.discover.ownership import redact_secrets

DEFAULT_MANIFEST_PATH = Path(__file__).resolve().parents[2] / "infrastructure" / "releases" / "manifest.json"
OFFICIAL_MODULES = ("core", "identity", "studio", "madison", "dmflow", "klead", "oferta-ativa")
MODULE_SUBDOMAINS = {
    "core": "@",
    "identity": "auth",
    "studio": "studio",
    "madison": "ads",
    "dmflow": "dmflow",
    "klead": "crm",
    "oferta-ativa": "oferta",
}


class PlanBlockedError(RuntimeError):
    """Levantado quando o preflight falhou ou a aprovação não corresponde ao plano."""


def compute_plan_hash(plan_payload: dict[str, Any]) -> str:
    """Calcula SHA-256 canônico do plano (sem campos voláteis de aprovação/timestamp)."""
    clean = {k: v for k, v in plan_payload.items() if k not in ("planHash", "approval")}
    raw = json.dumps(clean, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _load_pinned_images(manifest_path: Path) -> list[dict[str, str]]:
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    images = list(data.get("thirdPartyImages", [])) + list(data.get("baseImages", []))
    out: list[dict[str, str]] = []
    for img in sorted(images, key=lambda item: str(item.get("id", ""))):
        out.append(
            {
                "id": str(img.get("id", "")),
                "pinnedRef": str(img.get("pinnedRef", "")),
                "indexDigest": str(img.get("indexDigest", "")),
            }
        )
    return out


def build_install_plan(
    snapshot: dict[str, Any],
    preflight_report: dict[str, Any],
    *,
    root_domain: str = "imobos.win",
    target_ipv4: str | None = None,
    modules: list[str] | tuple[str, ...] | None = None,
    manifest_path: Path | None = None,
    include_www_redirect: bool = True,
) -> dict[str, Any]:
    """Constrói um plano de instalação determinístico e sem segredos.

    Bloqueia explicitamente quando `preflight_report["status"] == "fail"`.
    """
    if preflight_report.get("status") == "fail":
        failing = [c["code"] for c in preflight_report.get("checks", []) if not c.get("passed")]
        raise PlanBlockedError(f"Plano bloqueado: preflight falhou ({', '.join(failing)}).")

    safe_snapshot = redact_secrets(snapshot)
    domain = root_domain.strip().lower()
    selected = tuple(modules) if modules is not None else OFFICIAL_MODULES
    mpath = manifest_path or DEFAULT_MANIFEST_PATH
    pinned_images = _load_pinned_images(mpath)

    dns_actions = []
    for mod in selected:
        sub = MODULE_SUBDOMAINS.get(mod)
        if not sub:
            continue
        fqdn = domain if sub == "@" else f"{sub}.{domain}"
        dns_actions.append(
            {
                "recordName": sub,
                "fqdn": fqdn,
                "type": "A",
                "target": target_ipv4,
                "proxied": False,
                "policy": "DNS only (TLS direto no Traefik / SIP sem proxy)",
            }
        )
    if include_www_redirect:
        dns_actions.append(
            {
                "recordName": "www",
                "fqdn": f"www.{domain}",
                "type": "CNAME",
                "target": domain,
                "proxied": True,
                "policy": "Redirecionamento 301 oficial para https://" + domain,
            }
        )

    plan: dict[str, Any] = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-070",
        "mode": "plan-only-awaiting-approval",
        "rootDomain": domain,
        "targetIpv4": target_ipv4,
        "snapshotHash": str(preflight_report.get("snapshotHash", "")),
        "modules": list(selected),
        "requiredLabels": {
            "com.imobos.managed": "true",
            "com.imobos.suite": "imobos",
            "com.imobos.domain": domain,
        },
        "pinnedImages": pinned_images,
        "dnsPlan": dns_actions,
        "preservedForeignResources": {
            "ownershipSummary": dict(preflight_report.get("ownershipSummary", {})),
            "preservedForeignRecords": list(preflight_report.get("preservedForeignRecords", [])),
        },
        "irreversibleActions": [
            "Criação inicial do banco lógico PostgreSQL 18.7 e usuários/roles isolados (não executa DROP).",
            "Emissão de certificados ACME de produção após validação de staging.",
        ],
        "executionOrder": [
            "prepare",
            "dns",
            "platform",
            "data",
            "identity",
            "applications",
            "ingress_tls",
            "verify",
            "handover",
        ],
        "readOnlyUntilApproved": True,
        "redacted": True,
    }
    plan = redact_secrets(plan)
    plan["planHash"] = compute_plan_hash(plan)
    return plan


def create_approval(plan: dict[str, Any], approved_by: str) -> dict[str, Any]:
    """Emite registro explícito de aprovação vinculado ao `planHash` exato."""
    actor = approved_by.strip()
    if not actor:
        raise ValueError("approved_by não pode ser vazio.")
    plan_hash = plan.get("planHash") or compute_plan_hash(plan)
    return {
        "schemaVersion": "1.0.0",
        "approvedBy": actor,
        "approvedAt": datetime.now(timezone.utc).isoformat(),
        "planHash": plan_hash,
        "rootDomain": plan.get("rootDomain"),
        "targetIpv4": plan.get("targetIpv4"),
    }


def verify_approval(plan: dict[str, Any], approval: dict[str, Any] | None) -> tuple[bool, str]:
    """Valida se a aprovação existe e corresponde bit a bit ao hash atual do plano."""
    if not approval or not isinstance(approval, dict):
        return False, "APPROVAL_MISSING"
    expected_hash = compute_plan_hash(plan)
    stored_hash = str(plan.get("planHash") or "")
    approved_hash = str(approval.get("planHash") or "")
    if not approved_hash:
        return False, "APPROVAL_HASH_MISSING"
    if not hmac.compare_digest(expected_hash, stored_hash):
        return False, "PLAN_TAMPERED"
    if not hmac.compare_digest(expected_hash, approved_hash):
        return False, "PLAN_HASH_MISMATCH"
    return True, "APPROVED"
