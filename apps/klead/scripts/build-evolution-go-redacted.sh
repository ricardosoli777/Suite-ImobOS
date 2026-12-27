#!/usr/bin/env bash
set -euo pipefail

UPSTREAM_REPO="https://github.com/evolution-foundation/evolution-go.git"
UPSTREAM_COMMIT="80d7c72c0727e091425d10f5654b7ccf07e01abe"
IMAGE_TAG="${EVOLUTION_IMAGE_TAG:-klead-evolution-go:0.7.3-klead1}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PATCH_FILE="${SCRIPT_DIR}/../patches/evolution-go-redact-webhook-url.patch"
POLL_PATCH_FILE="${SCRIPT_DIR}/../patches/evolution-go-poll-vote-jid.patch"
HANDSHAKE_PATCH_FILE="${SCRIPT_DIR}/../patches/evolution-go-wa-handshake-version.patch"
BUILD_DIR="$(mktemp -d)"

cleanup() {
  rm -rf -- "${BUILD_DIR}"
}
trap cleanup EXIT

git -C "${BUILD_DIR}" init -q evolution-go
git -C "${BUILD_DIR}/evolution-go" remote add origin "${UPSTREAM_REPO}"
git -C "${BUILD_DIR}/evolution-go" fetch --depth=1 origin "${UPSTREAM_COMMIT}"
git -C "${BUILD_DIR}/evolution-go" checkout --detach FETCH_HEAD

actual_commit="$(git -C "${BUILD_DIR}/evolution-go" rev-parse HEAD)"
if [[ "${actual_commit}" != "${UPSTREAM_COMMIT}" ]]; then
  echo "Unexpected upstream commit: ${actual_commit}" >&2
  exit 1
fi

git -C "${BUILD_DIR}/evolution-go" apply --check "${PATCH_FILE}"
git -C "${BUILD_DIR}/evolution-go" apply "${PATCH_FILE}"
git -C "${BUILD_DIR}/evolution-go" apply --check "${POLL_PATCH_FILE}"
git -C "${BUILD_DIR}/evolution-go" apply "${POLL_PATCH_FILE}"
git -C "${BUILD_DIR}/evolution-go" apply --check "${HANDSHAKE_PATCH_FILE}"
git -C "${BUILD_DIR}/evolution-go" apply "${HANDSHAKE_PATCH_FILE}"

# Nunca enviar credenciais ao contexto de build.
cat >> "${BUILD_DIR}/evolution-go/.dockerignore" <<'EOF'
.env
.env.*
**/.env
**/.env.*
*.env
*.pem
*.key
*.p12
*.pfx
id_rsa*
id_ed25519*
secrets/
.git
EOF

git -C "${BUILD_DIR}/evolution-go" diff --check

docker build \
  --build-arg VERSION="0.7.3-klead-patches1" \
  -t "${IMAGE_TAG}" \
  "${BUILD_DIR}/evolution-go"

echo "Built ${IMAGE_TAG} from ${UPSTREAM_COMMIT}"
