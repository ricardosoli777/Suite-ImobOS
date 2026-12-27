#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ "${1:-}" == --install-prerequisites ]]; then
  exec bash "$root/scripts/doctor.sh" --install
fi
exec bash "$root/installer/install.sh" "$@"
