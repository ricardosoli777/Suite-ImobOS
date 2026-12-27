#!/usr/bin/env bash
# Inventário do host. Nenhuma instalação sem --install e confirmação explícita.
set -euo pipefail
mode="${1:---check}"
case "$mode" in --check|--install) ;; *) echo 'Uso: bash scripts/doctor.sh [--check|--install]' >&2; exit 2;; esac
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
have() { command -v "$1" >/dev/null 2>&1; }
confirm() {
  local answer=''
  printf '\n%s\nDigite INSTALAR para autorizar; Enter cancela: ' "$1"
  read -r answer || return 1
  [[ "$answer" == INSTALAR ]]
}
admin() { if [[ "$EUID" == 0 ]]; then "$@"; else sudo "$@"; fi; }
os_value() { sed -n "s/^$1=//p" /etc/os-release | tr -d '"' | head -n 1; }
installed() { [[ "$(dpkg-query -W -f='${db:Status-Status}' "$1" 2>/dev/null || true)" == installed ]]; }
install_linux_docker() (
  local distro codename arch conflict
  [[ -f /etc/os-release ]] || { echo 'Distribuição não identificada; instalação manual necessária.'; return 1; }
  distro="$(os_value ID)"; codename="$(os_value VERSION_CODENAME)"
  case "$distro:$codename" in ubuntu:jammy|ubuntu:noble|ubuntu:resolute|ubuntu:stonking|debian:bookworm|debian:trixie) ;; *) echo 'Instalação automática: Ubuntu 22.04/24.04/26.04/26.10 ou Debian 12/13. Veja docs/20-instalacao-e-ferramentas.md.'; return 1;; esac
  have apt-get && have dpkg || return 1
  if [[ "$EUID" != 0 ]] && ! have sudo; then echo 'Execute com uma conta administrativa (sudo ausente).'; return 1; fi
  for conflict in docker.io docker-compose docker-compose-v2 docker-doc docker-buildx podman-docker containerd runc; do
    if installed "$conflict"; then echo "Pacote existente $conflict: revise a instalação manualmente. Nada será removido."; return 1; fi
  done
  if [[ -e /etc/apt/sources.list.d/docker.sources || -e /etc/apt/sources.list.d/docker.list || -e /etc/apt/keyrings/docker.asc ]]; then
    echo 'Configuração Docker existente: preserve/repare o repositório manualmente; não será sobrescrito.'; return 1
  fi
  confirm "Instalar pelo repositório oficial download.docker.com ($distro/$codename): ca-certificates, curl, docker-ce, docker-ce-cli, containerd.io, Buildx e Compose. Criará chave/repositório APT e poderá iniciar o serviço Docker. Não remove pacotes existentes." || { echo 'Instalação cancelada.'; return 1; }
  admin apt-get update
  admin apt-get install -y ca-certificates curl
  local keyfile sourcefile
  keyfile="$(mktemp)"; sourcefile="$(mktemp)"
  trap 'rm -f "$keyfile" "$sourcefile"' EXIT
  curl --fail --silent --show-error --location --proto '=https' "https://download.docker.com/linux/$distro/gpg" -o "$keyfile"
  arch="$(dpkg --print-architecture)"
  printf 'Types: deb\nURIs: https://download.docker.com/linux/%s\nSuites: %s\nComponents: stable\nArchitectures: %s\nSigned-By: /etc/apt/keyrings/docker.asc\n' "$distro" "$codename" "$arch" > "$sourcefile"
  admin install -m 0755 -d /etc/apt/keyrings
  admin install -m 0644 "$keyfile" /etc/apt/keyrings/docker.asc
  admin install -m 0644 "$sourcefile" /etc/apt/sources.list.d/docker.sources
  admin apt-get update
  admin apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
)
echo "DMFlow — inventário ($(uname -s) / $(uname -m))"
echo 'Obrigatórios no host: Docker e Compose. Demais ferramentas abaixo são informativas.'
for tool in docker git node npm ffmpeg ffprobe openssl python3; do
  if have "$tool"; then
    version="$($tool --version 2>/dev/null | head -n 1 || true)"
    [[ "$tool" != openssl ]] || version="$(openssl version 2>/dev/null || true)"
    [[ "$tool" != ffmpeg && "$tool" != ffprobe ]] || version="$($tool -version 2>/dev/null | head -n 1 || true)"
    printf '[INSTALADO] %-10s %s\n' "$tool" "$version"
  else printf '[AUSENTE]   %-10s %s\n' "$tool" '(opcional, exceto docker)'; fi
done
if [[ "$mode" == --install ]]; then
  if ! have docker; then
    if [[ "$(uname -s)" == Linux ]]; then install_linux_docker
    elif [[ "$(uname -s)" == Darwin ]] && have brew; then
      confirm 'Instalar Docker Desktop com brew install --cask docker? O aplicativo precisa ser aberto depois.' || exit 1
      brew install --cask docker
    else echo 'Instale Docker Desktop conforme https://docs.docker.com/get-docker/ e rode novamente.'; exit 1; fi
  elif ! docker compose version >/dev/null 2>&1; then
    if have apt-get && installed docker-ce; then
      confirm 'Instalar o plugin Compose do repositório Docker já configurado: apt-get install docker-compose-plugin docker-buildx-plugin?' || exit 1
      admin apt-get install -y docker-compose-plugin docker-buildx-plugin
    else echo 'Docker existente sem Compose: atualize pelo mesmo método de instalação. Nada será substituído.'; exit 1; fi
  fi
  if ! docker info >/dev/null 2>&1; then
    echo 'Docker instalado, mas daemon inacessível. Abra Docker Desktop ou revise serviço/permissão e execute novamente.'
  fi
fi
missing=0
if ! have docker; then echo '[FALTA] Docker'; missing=1
elif ! docker compose version; then echo '[FALTA] Compose v2+'; missing=1
elif ! docker info >/dev/null 2>&1; then echo '[FALTA] Acesso ao daemon Docker (não alteramos grupos/permissões).'; missing=1
else
  echo '[OK] Docker e Compose acessíveis.'
  docker info --format 'Sistema dos contêineres: {{.OSType}} | Swarm: {{.Swarm.LocalNodeState}}'
  [[ "$(docker info --format '{{.OSType}}')" == linux ]] || { echo '[FALTA] Selecione contêineres Linux.'; missing=1; }
  echo 'Serviços deste projeto (se já configurados):'
  docker compose ps --format 'table {{.Name}}\t{{.State}}\t{{.Health}}' 2>/dev/null || true
  echo 'Contêineres DMFlow existentes (inclui instalação Swarm):'
  docker ps --filter name=dmflow --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' || true
fi
echo 'Disco disponível:'; df -h "$root" | tail -n 1
echo 'Portas locais usadas pelo Compose: 3000, 4000, 9001 (uso atual pode ser do próprio DMFlow).'
if have ss; then ss -ltn | awk 'NR==1 || /:(3000|4000|9001)[[:space:]]/'
elif have lsof; then lsof -nP -iTCP:3000 -iTCP:4000 -iTCP:9001 -sTCP:LISTEN || true
else echo 'Consulta de portas indisponível (ss/lsof ausentes; opcionais).'; fi
if [[ -f .env ]]; then echo '[CONFIG] .env existente; preservado. Valores não exibidos.'
else echo '[CONFIG] .env ausente. O setup cria o exemplo para preenchimento.'; fi
echo 'PostgreSQL 16, Redis 7, MinIO, Node e FFmpeg são fornecidos pelas imagens. Serviços externos exigem configuração no painel/.env.'
exit "$missing"
