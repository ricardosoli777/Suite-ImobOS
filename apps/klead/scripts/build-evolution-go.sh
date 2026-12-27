#!/usr/bin/env bash
set -euo pipefail
# Novas instalações e produção usam a mesma revisão e os mesmos patches.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "${SCRIPT_DIR}/build-evolution-go-redacted.sh"
