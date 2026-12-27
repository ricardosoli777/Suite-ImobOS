# MP-007 — Manifesto imutável de imagens, digests e origens de compilação

**Executada e verificada.** Todas as 16 imagens oficiais de registro (`8` serviços de infraestrutura + `8` imagens-base) tiveram seus digests `sha256` e plataformas consultados diretamente nos registros OCI oficiais (`registry-1.docker.io`, `quay.io`, `mirror.gcr.io`). Zero tags `:latest` são permitidas no manifesto alvo.

- **Manifesto legível por máquina:** [infrastructure/releases/manifest.json](../../infrastructure/releases/manifest.json)
- **Validador determinístico:** [verify_mp007_manifest.py](_evidence/verify_mp007_manifest.py)
- **Evidência de validação:** [mp-007-verification.json](_evidence/mp-007-verification.json)

## 1. Descoberta relevante de plataforma (multi-arch)

**Todas as 16 imagens oficiais resolvidas suportam tanto `linux/amd64` quanto `linux/arm64` (`linux/arm64/v8`).** A plataforma primária homologada do plano continua `linux/amd64`, mas os digests multi-arch ficam já documentados para facilitar eventual decisão futura por instância `arm64`.

## 2. Imagens de infraestrutura fixadas (`thirdPartyImages` — 8)

| Serviço | Imagem / tag | `indexDigest` | `linux/amd64` | `linux/arm64` | Licença |
|---|---|---|---|---|---|
| `traefik` | `docker.io/library/traefik:v3.5.3` | `sha256:d6be8725…5d4af8` | `sha256:c8bcb479…6a8c8b` | `sha256:bf34d2e9…1364e1` | `MIT` |
| `postgres` (comum) | `docker.io/library/postgres:18.7-bookworm` | `sha256:d010eedf…3fcbc0` | `sha256:6cac465f…cf774` | `sha256:cbf115aa…ae7ec` | `PostgreSQL` |
| `keycloak` | `quay.io/keycloak/keycloak:26.8.4` | `sha256:d6fa62cd…bb165` | `sha256:0e7db0ed…0f4f` | `sha256:9e492e28…19824` | `Apache-2.0` |
| `redis` | `docker.io/library/redis:7.4-alpine` | `sha256:7f7d30b7…287fbe` | `sha256:e4ee3e03…ded446` | `sha256:52d1ea8a…e13db` | `RSALv2/SSPLv1/AGPLv3` |
| `asterisk` | `docker.io/andrius/asterisk` (digest original) | `sha256:4cfb208f…254b92` | `sha256:2a9f6de5…572efa` | `sha256:f6bb3d92…28eda` | `GPL-2.0 + MIT` |
| `prometheus` | `docker.io/prom/prometheus:v3.17.0` | `sha256:a6f2ddb4…0761c` | `sha256:d186bac2…49bc9` | `sha256:edf14390…c6e7` | `Apache-2.0` |
| `node-exporter` | `docker.io/prom/node-exporter:v1.13.1` | `sha256:7296504d…16dfe` | `sha256:f99f6e8d…70eb` | `sha256:d3678411…cf90a` | `Apache-2.0` |
| `restic` | `docker.io/restic/restic:0.20.0` | `sha256:93999df8…1555a` | `sha256:c6d6b461…6ca91` | `sha256:dcff2f68…fb303` | `BSD-2-Clause` |

*(Digests completos de 64 hexadecimais estão gravados em [manifest.json](../../infrastructure/releases/manifest.json).)*

## 3. Imagens-base de build/runtime (`baseImages` — 8)

| ID | Imagem / tag | `indexDigest` | Observação |
|---|---|---|---|
| `python-3.12-slim` | `docker.io/library/python:3.12-slim` | `sha256:df5f432e…d3f76` | KLEAD backend |
| `python-3.11-slim` | `docker.io/library/python:3.11-slim` | `sha256:db3ff2e1…53a93` | Oferta Ativa backend (digest já fixado no Dockerfile original) |
| `node-20-alpine` | `docker.io/library/node:20-alpine` | `sha256:fb4cd12c…72293` | KLEAD frontend |
| `node-22-alpine` | `docker.io/library/node:22-alpine` | `sha256:83d923b3…96400` | DMFlow backend/frontend/worker |
| `node-24-trixie-slim` | `docker.io/library/node:24-trixie-slim` | `sha256:fc3d17e5…96fe6` | Madison (espelho idêntico em `mirror.gcr.io/library/node:24-trixie-slim`) |
| `node-24-bookworm-slim` | `docker.io/library/node:24-bookworm-slim` | `sha256:57701ab7…c0202` | Base prevista para Studio e Core |
| `golang-1.26-alpine` | `docker.io/library/golang:1.26-alpine` | `sha256:4d2cf55d…73bbe` | Compilação MinIO |
| `alpine-3.23` | `docker.io/library/alpine:3.23` | `sha256:469c9ea4…71eb2` | Runtime MinIO |

## 4. Imagens compiladas a partir do código-fonte (`sourceBuiltImages` — 14 alvos)

- **`imobos/dmflow-minio`**: receita `apps/dmflow/infra/minio/Dockerfile` (`AGPL-3.0-only`), fonte `minio/minio` commit `7aac2a2c5b7c882e68c1ce017d8256be2feea27f`, checksum do tarball `sha256:71794c2d…abcd6`, bases `golang-1.26-alpine` + `alpine-3.23`.
- **`imobos/evolution-go`**: script `apps/klead/scripts/build-evolution-go-redacted.sh`, fonte `evolution-foundation/evolution-go` commit `80d7c72c0727e091425d10f5654b7ccf07e01abe`, argumento `VERSION=0.7.3-klead-patches1` e 3 patches verificados por SHA-256 em `apps/klead/patches/`.
- **Módulos existentes com Dockerfile fixado por SHA-256:** `klead-backend`, `klead-frontend`, `dmflow-backend`, `dmflow-frontend`, `dmflow-worker`, `madison-web`, `madison-agent`, `madison-scheduler` e `oferta-ativa-backend` (todos vinculados ao commit exato da importação em `main` e aos SHA-256 dos respectivos lockfiles).
- **Alvos com Dockerfile futuro:** `imobos/studio-api` e `imobos/studio-worker` (empacotamento Linux/Playwright/FFmpeg/ONNX na `MP-045`); `imobos/core` (módulo novo na `MP-062`).

## 5. Tags `:latest` legadas bloqueadas

Três ocorrências mutáveis foram catalogadas nos arquivos importados e ficam **proibidas** nos stacks finais da suíte:
1. `apps/dmflow/infra/docker-stack.yml`: `minio/minio:latest` → substituída por `imobos/dmflow-minio`.
2. `apps/klead/docker-compose.yml`: `cloudflare/cloudflared:latest` → substituída pelo ingress único Traefik `v3.5.3`.
3. `apps/klead/docker-stack.yml`: defaults `klead_backend:latest` / `klead_frontend:latest` → substituídos por digests após build Linux.

## 6. Limitação factual e SBOM

- O host local Windows **não possui Docker Engine instalado**. Por isso, a compilação reproduzível e a geração de SBOMs (`SPDX-2.3` / `CycloneDX-1.5` via `docker buildx build --sbom=true --provenance=mode=max` ou `syft`) das imagens próprias ficam vinculadas ao host Linux com Docker Engine `>= 28` antes da promoção (`MP-008`/`MP-011`/`MP-076`/`MP-079`).
- A versão exata do pacote `docker-ce` (Ubuntu 24.04 amd64) será travada na `MP-011` na VPS limpa.
- A licença do Redis `7.4-alpine` (`RSALv2/SSPLv1/AGPLv3`) permanece sinalizada para revisão na `MP-079`.

## 7. Reversão e próximo passo

- **Reversão:** `git revert <commit-mp-007>`, retornando ao estado anterior sem tocar em `apps/*` ou nos originais.
- **Próximo passo:** **`MP-008`** (*Homologar aplicativos e schemas Evolution no PostgreSQL 18.7*) — exige um ambiente com **Docker Engine Linux** para subir `postgres:18.7-bookworm` e validar `KLEAD`, `Evolution Go`, `DMFlow` (Prisma), `Madison` (Drizzle), `Keycloak` e metadados `Studio`.
