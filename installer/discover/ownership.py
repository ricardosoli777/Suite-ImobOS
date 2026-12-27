"""Classificação estrita de propriedade de recursos e redação de segredos."""

from __future__ import annotations

from typing import Any

MANAGED_LABEL = "com.imobos.managed"
SUITE_LABEL = "com.imobos.suite"
DOMAIN_LABEL = "com.imobos.domain"

RESERVED_SUITE_TOKENS = (
    "imobos",
    "klead",
    "dmflow",
    "madison",
    "oferta-ativa",
    "ofertaativa",
    "keycloak",
    "traefik",
    "studio",
)

SECRET_KEY_SUBSTRINGS = (
    "secret",
    "token",
    "password",
    "passwd",
    "api_key",
    "apikey",
    "private_key",
    "credential",
)


def classify_resource(
    name: str,
    labels: dict[str, Any] | None = None,
    expected_domain: str = "imobos.win",
) -> str:
    """Classifica um recurso como `imobos_owned`, `ambiguous` ou `foreign`.

    Regras:
    - Somente recursos com `com.imobos.managed == "true"` e domínio compatível
      são considerados `imobos_owned`.
    - Colisão de nome com tokens reservados da suíte sem label explícita (ou com
      label de outro domínio) é sempre classificada como `ambiguous`.
    - Demais recursos pertencem a terceiros (`foreign`) e nunca são adotados.
    """
    lbl = {str(k): str(v) for k, v in (labels or {}).items()}
    managed = lbl.get(MANAGED_LABEL, "").strip().lower() == "true"
    label_domain = lbl.get(DOMAIN_LABEL, "").strip().lower()
    exp_domain = expected_domain.strip().lower()
    low_name = (name or "").strip().lower()

    if managed:
        if label_domain and label_domain != exp_domain:
            return "ambiguous"
        suite_val = lbl.get(SUITE_LABEL, "imobos").strip().lower()
        if suite_val != "imobos":
            return "ambiguous"
        return "imobos_owned"

    if any(tok in low_name for tok in RESERVED_SUITE_TOKENS):
        return "ambiguous"

    return "foreign"


def redact_secrets(value: Any) -> Any:
    """Redige recursivamente valores cujas chaves indiquem credenciais ou segredos."""
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for k, v in value.items():
            low_k = str(k).lower()
            if any(sub in low_k for sub in SECRET_KEY_SUBSTRINGS):
                sanitized[str(k)] = "[REDACTED]"
            else:
                sanitized[str(k)] = redact_secrets(v)
        return sanitized
    if isinstance(value, list):
        return [redact_secrets(item) for item in value]
    return value
