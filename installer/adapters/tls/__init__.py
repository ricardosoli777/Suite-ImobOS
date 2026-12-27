"""Adaptador TLS / Traefik v3.5.3 do instalador imobOS (MP-071)."""

from .traefik import (
    ACME_PROD_CA,
    ACME_STAGING_CA,
    build_traefik_routes,
    evaluate_acme_promotion,
    evaluate_cert_renewal,
    rollback_traefik_routes,
)

__all__ = [
    "ACME_PROD_CA",
    "ACME_STAGING_CA",
    "build_traefik_routes",
    "evaluate_acme_promotion",
    "evaluate_cert_renewal",
    "rollback_traefik_routes",
]
