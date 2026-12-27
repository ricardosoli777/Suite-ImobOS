"""Rotas exatas Traefik v3.5.3, promoção ACME staging->produção e renovação (MP-071)."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from installer.plan.planner import MODULE_SUBDOMAINS, OFFICIAL_MODULES

ACME_STAGING_CA = "https://acme-staging-v02.api.letsencrypt.org/directory"
ACME_PROD_CA = "https://acme-v02.api.letsencrypt.org/directory"

MODULE_PRIORITIES = {
    "core": 100,
    "identity": 120,
    "studio": 110,
    "madison": 110,
    "dmflow": 110,
    "klead": 110,
    "oferta-ativa": 110,
}


def build_traefik_routes(
    *,
    root_domain: str = "imobos.win",
    enabled_modules: list[str] | tuple[str, ...] | None = None,
) -> list[dict[str, Any]]:
    """Gera rotas `Host(...)` exatas apenas para os módulos ativos (sem curingas)."""
    domain = root_domain.strip().lower().rstrip(".")
    selected = tuple(enabled_modules) if enabled_modules is not None else OFFICIAL_MODULES
    routes: list[dict[str, Any]] = []

    for mod in selected:
        sub = MODULE_SUBDOMAINS.get(mod)
        if not sub:
            continue
        host = domain if sub == "@" else f"{sub}.{domain}"
        routes.append(
            {
                "id": f"imobos-{mod}",
                "module": mod,
                "host": host,
                "rule": f"Host(`{host}`)",
                "entrypoints": ["websecure"],
                "redirectFromEntrypoint": "web",
                "priority": MODULE_PRIORITIES.get(mod, 100),
                "tls": True,
                "wildcard": False,
                "managedBy": "imobos",
            }
        )
    return routes


def evaluate_acme_promotion(
    staging_result: dict[str, Any],
    *,
    dns_verified: bool,
    prod_authorized: bool,
) -> dict[str, Any]:
    """Exige staging ACME aprovado, DNS verificado e autorização antes da produção."""
    if not dns_verified:
        return {"allowed": False, "code": "DNS_NOT_VERIFIED", "caServer": ACME_STAGING_CA}
    if not staging_result.get("passed", False):
        return {"allowed": False, "code": "ACME_STAGING_FAILED", "caServer": ACME_STAGING_CA}
    if not prod_authorized:
        return {"allowed": False, "code": "PROD_NOT_AUTHORIZED", "caServer": ACME_STAGING_CA}
    return {"allowed": True, "code": "PROD_ACME_ALLOWED", "caServer": ACME_PROD_CA}


def evaluate_cert_renewal(days_remaining: int, *, renew_threshold_days: int = 30) -> str:
    """Retorna `RENEWAL_REQUIRED` quando o certificado estiver dentro da janela de renovação."""
    return "RENEWAL_REQUIRED" if days_remaining <= renew_threshold_days else "VALID"


def rollback_traefik_routes(
    current_routes: list[dict[str, Any]],
    previous_owned_routes: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Substitui apenas rotas com `managedBy == 'imobos'`, preservando rotas/certificados externos."""
    foreign = [deepcopy(r) for r in current_routes if r.get("managedBy") != "imobos"]
    restored_owned = [deepcopy(r) for r in previous_owned_routes]
    return foreign + restored_owned
