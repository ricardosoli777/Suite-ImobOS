"""Motor de pré-verificação somente leitura do instalador imobOS (MP-069)."""

from .checks import EXPECTED_DNS_LABELS, run_preflight

__all__ = ["EXPECTED_DNS_LABELS", "run_preflight"]
