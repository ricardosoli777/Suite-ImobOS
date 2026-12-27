#!/usr/bin/env bash
# Can be downloaded alone, or run from a source checkout. Never pipes code into a shell.
set -euo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if ! command -v python3 >/dev/null 2>&1 || ! python3 -c 'import sys; sys.exit(sys.version_info < (3,9))' 2>/dev/null; then
  if [[ "${1:-}" == --check ]]; then echo 'Python 3.9+ ausente. Execute sem --check para instalar.'; exit 1; fi
  echo 'O assistente precisa de Python 3.9+; a aplicação roda em containers.'
  read -r -p 'Instalar Python pelo gerenciador do sistema? [s/N] ' answer
  [[ "$answer" == s || "$answer" == S ]] || exit 1
  if [[ "$(uname -s)" == Darwin ]]; then
    if ! command -v brew >/dev/null 2>&1; then
      echo 'Instalando Homebrew pelo script oficial (pode pedir senha e ferramentas Apple).'
      temp_brew="$(mktemp)"
      curl --fail --location --proto '=https' https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh -o "$temp_brew"
      /bin/bash "$temp_brew"
      rm -f "$temp_brew"
      if [[ -x /opt/homebrew/bin/brew ]]; then eval "$(/opt/homebrew/bin/brew shellenv)"; else eval "$(/usr/local/bin/brew shellenv)"; fi
    fi
    brew install python
  elif command -v apt-get >/dev/null 2>&1; then
    if [[ "$EUID" == 0 ]]; then apt-get update; apt-get install -y python3 ca-certificates;
    else sudo apt-get update; sudo apt-get install -y python3 ca-certificates; fi
  elif command -v dnf >/dev/null 2>&1; then
    if [[ "$EUID" == 0 ]]; then dnf install -y python3 ca-certificates; else sudo dnf install -y python3 ca-certificates; fi
  else echo 'Instale Python 3.9+ e execute novamente.'; exit 1; fi
fi
python3 -c 'import sys; sys.exit(sys.version_info < (3,9))' || { echo 'Python 3.9+ necessário.'; exit 1; }
if [[ -f "$script_dir/install.py" ]]; then
  exec python3 "$script_dir/install.py" "$@"
fi
temp_bootstrap="$(mktemp -d)"
trap 'rm -f "$temp_bootstrap/bootstrap.py"; rmdir "$temp_bootstrap"' EXIT
python3 -c 'import urllib.request,sys; urllib.request.urlretrieve("https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/bootstrap.py",sys.argv[1])' "$temp_bootstrap/bootstrap.py"
python3 "$temp_bootstrap/bootstrap.py" "$@"
