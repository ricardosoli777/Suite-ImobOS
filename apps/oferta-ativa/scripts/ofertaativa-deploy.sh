#!/usr/bin/env bash
set -Eeuo pipefail

# Deploy controlado do backend Oferta Ativa em Docker Swarm.
# Modos mutáveis exigem --execute e nunca constroem/recriam imagens.

SERVICE="ofertaativa_backend"
ASTERISK_SERVICE="ofertaativa_asterisk"
DB_PATH="/root/ofertaativa/contacts/autodialer.db"
BACKUP_ROOT="/root/deploy-backups"
LOCK_FILE="/run/lock/ofertaativa-deploy.lock"
TIMEOUT_SECONDS=120

ACTION="${1:-help}"
if [[ $# -gt 0 ]]; then
  shift
fi
if [[ "$ACTION" == "-h" || "$ACTION" == "--help" ]]; then
  ACTION="help"
fi

CANDIDATE_IMAGE=""
CANDIDATE_ID=""
ROLLBACK_IMAGE=""
ROLLBACK_ID=""
EXECUTE=false
LAST_BACKUP_DIR=""

usage() {
  printf '%s\n' \
    'Uso:' \
    '  ofertaativa-deploy.sh preflight [opções]' \
    '  ofertaativa-deploy.sh backup [opções] --execute' \
    '  ofertaativa-deploy.sh deploy [opções] --execute' \
    '  ofertaativa-deploy.sh rollback [opções] --execute' \
    '' \
    'Opções obrigatórias:' \
    '  --candidate-image IMAGEM   Ex.: ofertaativa-backend:1.0.4-rc1' \
    '  --candidate-id SHA256      ID completo esperado da candidata' \
    '  --rollback-image IMAGEM    Ex.: ofertaativa-backend:1.0.3' \
    '  --rollback-id SHA256       ID completo esperado do rollback' \
    '' \
    'Opções:' \
    '  --timeout SEGUNDOS         Espera de convergência (padrão: 120)' \
    '  --execute                  Obrigatório em backup/deploy/rollback' \
    '  -h, --help                 Mostra esta ajuda' \
    '' \
    'O script nunca executa docker build, nunca usa latest e nunca reinicia Asterisk.'
}

die() {
  printf 'ERRO: %s\n' "$*" >&2
  exit 1
}

log() {
  printf '[%s] %s\n' "$(date --iso-8601=seconds)" "$*"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --candidate-image)
      [[ $# -ge 2 ]] || die "valor ausente para --candidate-image"
      CANDIDATE_IMAGE="$2"
      shift 2
      ;;
    --candidate-id)
      [[ $# -ge 2 ]] || die "valor ausente para --candidate-id"
      CANDIDATE_ID="$2"
      shift 2
      ;;
    --rollback-image)
      [[ $# -ge 2 ]] || die "valor ausente para --rollback-image"
      ROLLBACK_IMAGE="$2"
      shift 2
      ;;
    --rollback-id)
      [[ $# -ge 2 ]] || die "valor ausente para --rollback-id"
      ROLLBACK_ID="$2"
      shift 2
      ;;
    --timeout)
      [[ $# -ge 2 ]] || die "valor ausente para --timeout"
      TIMEOUT_SECONDS="$2"
      shift 2
      ;;
    --execute)
      EXECUTE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "opção desconhecida: $1"
      ;;
  esac
done

if [[ "$ACTION" == "help" ]]; then
  usage
  exit 0
fi

case "$ACTION" in
  preflight|backup|deploy|rollback) ;;
  *) die "ação desconhecida: $ACTION" ;;
esac

[[ "$TIMEOUT_SECONDS" =~ ^[1-9][0-9]*$ ]] || die "timeout deve ser inteiro positivo"
[[ "$CANDIDATE_IMAGE" == ofertaativa-backend:* ]] || die "imagem candidata inválida"
[[ "$ROLLBACK_IMAGE" == ofertaativa-backend:* ]] || die "imagem de rollback inválida"
[[ "$CANDIDATE_IMAGE" != *:latest ]] || die "latest é proibida"
[[ "$ROLLBACK_IMAGE" != *:latest ]] || die "latest é proibida"
[[ "$CANDIDATE_IMAGE" != "$ROLLBACK_IMAGE" ]] || die "candidata e rollback devem ser diferentes"
[[ "$CANDIDATE_ID" =~ ^sha256:[0-9a-f]{64}$ ]] || die "ID da candidata inválido"
[[ "$ROLLBACK_ID" =~ ^sha256:[0-9a-f]{64}$ ]] || die "ID do rollback inválido"

if [[ "$ACTION" != "preflight" && "$EXECUTE" != true ]]; then
  die "$ACTION exige --execute"
fi

for command in docker python3 sha256sum flock grep head install chmod date sleep id; do
  command -v "$command" >/dev/null 2>&1 || die "comando ausente: $command"
done
[[ "$(id -u)" == "0" ]] || die "execute como root"

exec 9>"$LOCK_FILE"
flock -n 9 || die "outro deploy do Oferta Ativa está em andamento"

image_id() {
  docker image inspect "$1" --format '{{.Id}}' 2>/dev/null || true
}

assert_image() {
  local image="$1"
  local expected="$2"
  local actual
  actual="$(image_id "$image")"
  [[ -n "$actual" ]] || die "imagem local ausente: $image"
  [[ "$actual" == "$expected" ]] || die "ID inesperado para $image: $actual"
}

container_id_for_service() {
  local service="$1"
  docker ps --filter "name=${service}" --format '{{.ID}}' | head -n 1
}

trunk_ready() {
  local asterisk_cid="$1"
  local registrations
  local endpoint
  registrations="$(docker exec "$asterisk_cid" asterisk -rx 'pjsip show registrations' | sed -E 's/\x1B\[[0-9;]*[[:alpha:]]//g')"
  if grep -q 'trunk_provider.*Registered' <<<"$registrations"; then
    return 0
  fi
  # Alguns provedores autorizam por IP e usam contato estático: nesse caso
  # não há REGISTER periódico para ficar como Registered, mas as chamadas
  # saintes funcionam normalmente. Aceita apenas um contato configurado e
  # não indisponível; canais/chamadas ativos continuam bloqueando o deploy.
  endpoint="$(docker exec "$asterisk_cid" asterisk -rx 'pjsip show endpoint trunk_provider_endpoint' | sed -E 's/\x1B\[[0-9;]*[[:alpha:]]//g')"
  grep -q 'Contact:.*trunk_provider_aor/sip:' <<<"$endpoint" \
    && ! grep -q 'Contact: .*Unavailable' <<<"$endpoint"
}

running_campaigns() {
  local backend_cid="$1"
  docker exec "$backend_cid" python -c \
    "import sqlite3; c=sqlite3.connect('/app/contacts/autodialer.db'); print(c.execute(\"select count(*) from campaigns where status='running'\").fetchone()[0])"
}

host_running_campaigns() {
  python3 - "$DB_PATH" <<'PY'
import sqlite3
import sys

connection = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
try:
    print(connection.execute(
        "select count(*) from campaigns where status='running'"
    ).fetchone()[0])
finally:
    connection.close()
PY
}

preflight() {
  local replicas
  local backend_cid
  local asterisk_cid
  local channels
  local registrations
  local campaigns

  assert_image "$CANDIDATE_IMAGE" "$CANDIDATE_ID"
  assert_image "$ROLLBACK_IMAGE" "$ROLLBACK_ID"

  replicas="$(docker service ls --filter "name=${SERVICE}" --format '{{.Replicas}}')"
  [[ "$replicas" == "1/1" ]] || die "$SERVICE sem saúde: $replicas"
  replicas="$(docker service ls --filter "name=${ASTERISK_SERVICE}" --format '{{.Replicas}}')"
  [[ "$replicas" == "1/1" ]] || die "$ASTERISK_SERVICE sem saúde: $replicas"

  backend_cid="$(container_id_for_service "$SERVICE")"
  asterisk_cid="$(container_id_for_service "$ASTERISK_SERVICE")"
  [[ -n "$backend_cid" && -n "$asterisk_cid" ]] || die "contêiner de serviço não encontrado"

  channels="$(docker exec "$asterisk_cid" asterisk -rx 'core show channels count')"
  grep -q '^0 active channels$' <<<"$channels" || die "há canais ativos; deploy bloqueado"
  grep -q '^0 active calls$' <<<"$channels" || die "há chamadas ativas; deploy bloqueado"

  trunk_ready "$asterisk_cid" || die "trunk sem registro ou contato estático válido"

  campaigns="$(running_campaigns "$backend_cid")"
  [[ "$campaigns" == "0" ]] || die "há $campaigns campanha(s) em execução"

  docker exec "$backend_cid" python -c \
    "import json,urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8000/mode',timeout=5); assert r.status==200 and json.load(r).get('mode')=='multi'" \
    || die "API atual não respondeu ao smoke test"

  log "preflight aprovado; zero chamadas/campanhas, trunk registrado e imagens conferidas"
}

rollback_preflight() {
  local replicas
  local asterisk_cid
  local channels
  local campaigns

  assert_image "$CANDIDATE_IMAGE" "$CANDIDATE_ID"
  assert_image "$ROLLBACK_IMAGE" "$ROLLBACK_ID"

  replicas="$(docker service ls --filter "name=${ASTERISK_SERVICE}" --format '{{.Replicas}}')"
  [[ "$replicas" == "1/1" ]] || die "$ASTERISK_SERVICE sem saúde: $replicas"
  asterisk_cid="$(container_id_for_service "$ASTERISK_SERVICE")"
  [[ -n "$asterisk_cid" ]] || die "contêiner do Asterisk não encontrado"

  channels="$(docker exec "$asterisk_cid" asterisk -rx 'core show channels count')"
  grep -q '^0 active channels$' <<<"$channels" || die "há canais ativos; rollback bloqueado"
  grep -q '^0 active calls$' <<<"$channels" || die "há chamadas ativas; rollback bloqueado"
  trunk_ready "$asterisk_cid" || die "trunk sem registro ou contato estático válido"

  campaigns="$(host_running_campaigns)"
  [[ "$campaigns" == "0" ]] || die "há $campaigns campanha(s) em execução"
  log "preflight de rollback aprovado sem depender da saúde do backend atual"
}

backup_state() {
  local timestamp
  local backup_dir
  local db_backup
  local current_image

  timestamp="$(date +%Y%m%d-%H%M%S)"
  backup_dir="${BACKUP_ROOT}/ofertaativa-deploy-${timestamp}"
  db_backup="${backup_dir}/autodialer.db"
  [[ ! -e "$backup_dir" ]] || die "diretório de backup já existe: $backup_dir"
  install -d -m 700 "$backup_dir"

  python3 - "$DB_PATH" "$db_backup" <<'PY'
import sqlite3
import sys

source_path, destination_path = sys.argv[1:]
source = sqlite3.connect(f"file:{source_path}?mode=ro", uri=True)
destination = sqlite3.connect(destination_path)
try:
    source.backup(destination)
    result = destination.execute("PRAGMA quick_check").fetchone()[0]
    if result != "ok":
        raise SystemExit(f"backup quick_check falhou: {result}")
finally:
    destination.close()
    source.close()
PY
  chmod 600 "$db_backup"
  sha256sum "$db_backup" >"${db_backup}.sha256"

  current_image="$(docker service inspect "$SERVICE" --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}')"
  python3 - "$backup_dir/deploy-metadata.json" "$current_image" \
    "$CANDIDATE_IMAGE" "$CANDIDATE_ID" "$ROLLBACK_IMAGE" "$ROLLBACK_ID" <<'PY'
import datetime
import json
import os
import sys

path, current, candidate, candidate_id, rollback, rollback_id = sys.argv[1:]
data = {
    "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "operator_uid": os.getuid(),
    "service": "ofertaativa_backend",
    "current_image": current,
    "candidate_image": candidate,
    "candidate_id": candidate_id,
    "rollback_image": rollback,
    "rollback_id": rollback_id,
}
with open(path, "x", encoding="utf-8") as stream:
    json.dump(data, stream, ensure_ascii=True, indent=2, sort_keys=True)
    stream.write("\n")
PY
  chmod 600 "$backup_dir/deploy-metadata.json"
  LAST_BACKUP_DIR="$backup_dir"
  log "backup consistente criado e validado: $backup_dir"
}

record_result() {
  local result="$1"
  local metadata
  [[ -n "$LAST_BACKUP_DIR" ]] || return 0
  metadata="$LAST_BACKUP_DIR/deploy-metadata.json"
  python3 - "$metadata" "$result" <<'PY'
import datetime
import json
import os
import sys

path, result = sys.argv[1:]
with open(path, encoding="utf-8") as stream:
    data = json.load(stream)
data["finished_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
data["result"] = result
temporary = path + ".tmp"
with open(temporary, "x", encoding="utf-8") as stream:
    json.dump(data, stream, ensure_ascii=True, indent=2, sort_keys=True)
    stream.write("\n")
os.replace(temporary, path)
PY
  chmod 600 "$metadata"
}

wait_for_image() {
  local expected_id="$1"
  local deadline=$((SECONDS + TIMEOUT_SECONDS))
  local replicas
  local cid
  local actual

  while (( SECONDS < deadline )); do
    replicas="$(docker service ls --filter "name=${SERVICE}" --format '{{.Replicas}}')"
    cid="$(container_id_for_service "$SERVICE")"
    if [[ "$replicas" == "1/1" && -n "$cid" ]]; then
      actual="$(docker inspect "$cid" --format '{{.Image}}')"
      if [[ "$actual" == "$expected_id" ]]; then
        if docker exec "$cid" python -c \
          "import json,urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8000/mode',timeout=5); assert r.status==200 and json.load(r).get('mode')=='multi'" \
          && docker logs "$cid" 2>&1 | grep -q 'conectado ao ARI'; then
          return 0
        fi
      fi
    fi
    sleep 2
  done
  return 1
}

update_service() {
  local image="$1"
  local failure_action="$2"
  docker service update \
    --image "$image" \
    --update-order stop-first \
    --update-failure-action "$failure_action" \
    --update-monitor 30s \
    --rollback-order stop-first \
    --rollback-failure-action pause \
    "$SERVICE"
}

rollback_service() {
  log "iniciando rollback explícito para $ROLLBACK_IMAGE"
  update_service "$ROLLBACK_IMAGE" pause
  wait_for_image "$ROLLBACK_ID" || die "rollback não convergiu; intervenção manual necessária"
  log "rollback concluído e API saudável em $ROLLBACK_IMAGE"
}

case "$ACTION" in
  preflight)
    preflight
    ;;
  backup)
    preflight
    backup_state
    record_result "backup_completed"
    ;;
  deploy)
    preflight
    backup_state
    log "atualizando somente $SERVICE para $CANDIDATE_IMAGE"
    if ! update_service "$CANDIDATE_IMAGE" rollback || ! wait_for_image "$CANDIDATE_ID"; then
      log "deploy falhou; executando rollback explícito"
      rollback_service
      record_result "deploy_failed_rollback_completed"
      exit 1
    fi
    record_result "deploy_completed_pending_real_call_tests"
    log "deploy convergiu; backup=$LAST_BACKUP_DIR"
    log "pendente: validar painel, ARI e chamadas reais antes de promover a release"
    ;;
  rollback)
    rollback_preflight
    backup_state
    rollback_service
    record_result "manual_rollback_completed"
    ;;
esac
