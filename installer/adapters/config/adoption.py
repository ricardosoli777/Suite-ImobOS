"""Adoção não destrutiva de arquivos `.env` existentes e templates `*_FILE`."""

from __future__ import annotations

from pathlib import Path
from typing import Any

PRESERVED_CRYPTO_KEYS = frozenset(
    {
        "DASHBOARD_SECRET",
        "JWT_SECRET",
        "SESSION_SECRET",
        "BETTER_AUTH_SECRET",
        "ENCRYPTION_KEY",
        "WEBHOOK_SECRET",
        "GMAIL_APP_PASSWORD",
        "META_APP_SECRET",
    }
)

GMAIL_KEYS = frozenset({"GMAIL_USER", "GMAIL_APP_PASSWORD", "GMAIL_SMTP_PORT"})

LEGACY_ARCHIVED_BY_MODULE = {
    "dmflow": frozenset({"RESEND_API_KEY", "RESEND_FROM"}),
}


def parse_env_file(path: Path) -> dict[str, str]:
    """Lê pares KEY=VALUE de um `.env` sem executar shell nem modificar o arquivo."""
    if not path.is_file():
        return {}
    result: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        key = k.strip()
        val = v.strip().strip('"').strip("'")
        if key:
            result[key] = val
    return result


def adopt_module_env(
    module: str,
    existing_env_path: Path | None,
    *,
    required_keys: list[str] | tuple[str, ...] = (),
    desired_defaults: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Produz relatório de adoção segura de `.env` sem nunca expor valores ou sobrescrever o arquivo."""
    existing = parse_env_file(existing_env_path) if existing_env_path else {}
    defaults = dict(desired_defaults or {})
    legacy_keys = LEGACY_ARCHIVED_BY_MODULE.get(module.lower(), frozenset())

    classifications: dict[str, dict[str, Any]] = {}
    conflicts: list[str] = []
    missing_required: list[str] = []

    all_keys = sorted(set(existing) | set(defaults) | set(required_keys))
    for key in all_keys:
        in_existing = key in existing and existing[key] != ""
        if key in legacy_keys and in_existing:
            classifications[key] = {
                "status": "legacy_archived_unused",
                "valueRedacted": "[REDACTED]",
                "note": "Chave legada preservada apenas em arquivo privado; fora da configuração-alvo.",
            }
        elif key in PRESERVED_CRYPTO_KEYS and in_existing:
            classifications[key] = {
                "status": "preserved_existing",
                "valueRedacted": "[REDACTED]",
                "note": "Chave sensível/criptográfica existente mantida intacta.",
            }
        elif key in GMAIL_KEYS and in_existing:
            classifications[key] = {
                "status": "adopted_mapped",
                "valueRedacted": "[REDACTED]",
                "note": "Transporte Gmail mapeado preservando valor existente.",
            }
        elif in_existing and key in defaults and existing[key] != defaults[key]:
            conflicts.append(key)
            classifications[key] = {
                "status": "conflict_requires_decision",
                "valueRedacted": "[REDACTED]",
                "note": "Valor existente difere do padrão desejado; nunca sobrescrito automaticamente.",
            }
        elif in_existing:
            classifications[key] = {
                "status": "preserved_existing",
                "valueRedacted": "[REDACTED]",
                "note": "Configuração existente preservada.",
            }
        elif key in required_keys:
            missing_required.append(key)
            classifications[key] = {
                "status": "missing_required",
                "valueRedacted": "",
                "note": "Chave obrigatória ausente; solicitar antes de subir o serviço.",
            }
        elif key in defaults:
            classifications[key] = {
                "status": "missing_optional_default_available",
                "valueRedacted": "",
                "note": "Pode ser inicializada apenas se ausente e aprovada.",
            }

    return {
        "schemaVersion": "1.0.0",
        "module": module,
        "mutatedSourceEnv": False,
        "secretsExposed": False,
        "conflictsCount": len(conflicts),
        "missingRequiredCount": len(missing_required),
        "conflicts": conflicts,
        "missingRequired": missing_required,
        "keys": classifications,
    }


def render_secret_file_template(module: str, secret_keys: list[str] | tuple[str, ...]) -> str:
    """Gera template `.env.template` baseado em `*_FILE`, sem valores reais."""
    lines = [
        f"# Template de segredos via arquivo para o módulo '{module}' (MP-070)",
        "# Preencha com caminhos de Docker Secrets/arquivos protegidos. Nunca coloque valores reais aqui.",
        "",
    ]
    for key in sorted(set(secret_keys)):
        clean = key.strip().upper()
        if not clean:
            continue
        file_var = clean if clean.endswith("_FILE") else f"{clean}_FILE"
        secret_name = clean.removesuffix("_FILE").lower()
        lines.append(f"{file_var}=/run/secrets/{module}_{secret_name}")
    return "\n".join(lines) + "\n"
