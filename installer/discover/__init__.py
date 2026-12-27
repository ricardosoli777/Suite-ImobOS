"""Descoberta somente leitura e classificação de propriedade (MP-069)."""

from .collector import collect_snapshot
from .ownership import (
    DOMAIN_LABEL,
    MANAGED_LABEL,
    SUITE_LABEL,
    classify_resource,
    redact_secrets,
)

__all__ = [
    "DOMAIN_LABEL",
    "MANAGED_LABEL",
    "SUITE_LABEL",
    "classify_resource",
    "collect_snapshot",
    "redact_secrets",
]
