# Application inventory

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Date: 2026-12-26. Evidence: [initial file baseline](evidencias/baseline-files.json), [file catalog](evidencias/files.csv), [manifests](evidencias/package-manifests.json), [dependencies](evidencias/direct-dependencies.json), [resolved lock entries](evidencias/resolved-dependencies.json), [test files](evidencias/test-files.json).

All paths below are relative to the workspace. Application source and its documentation are unchanged.

## Coverage and provenance

| Application | Actual source root | Files | Bytes | Recognized test files | Provenance |
|---|---|---:|---:|---:|---|
| KLEAD | KLEAD-main/KLEAD-main | 223 | 4,750,486 | 36 | No Git metadata; source commit unverified |
| Oferta Ativa | ofertaativa-main/ofertaativa-main | 90 | 9,212,685 | 14 | No Git metadata; source commit unverified |
| DMFlow | DmFlow-main/DmFlow-main | 320 | 4,746,092 | 66 | No Git metadata; source commit unverified |
| Madison | madison-main/madison-main | 2,581 | 35,094,437 | 757 | README identifies zernio-dev/madison; release 0.1.6 declared, exact source commit unverified |
| Studio | volktra-editor-main | 291 | 44,817,332 | 21 | README identifies o-dev-oculto/volktra-editor; version 3.0.0, commit unverified |
| Total | Five source roots | 3,505 | 98,621,032 | 894 | File hashes identify this local snapshot |

Test-file counts use explicit *.test.*, *.spec.* and test_*.py names, not test-case counts, coverage, or passing results. Broader filename heuristics in application-counts.json include fixtures/configs and must not be mistaken for this count. Exact origins for the three owner applications require upstream verification; directory names alone are not provenance.

No .git directory, .git file, .gitmodules, symlink or worktree marker was found. Do not infer “clean working tree”: without Git history, local changes and branches cannot be determined. Preserve these snapshots and obtain the approved original histories before import. Root is not a checkout of the official repository.

## KLEAD

| Area | Observed implementation |
|---|---|
| Product | WhatsApp qualification, SDR, inbox, CRM, funnel, individual follow-up, assignment/roleta, bulk sender, Meta metrics/conversions and billing |
| Frontend | dashboard/frontend; Next 16.2.10, React/React DOM 19.2.4; Tailwind locked 4.2.2, TypeScript 5.9.3; npm lock |
| Backend | dashboard/backend; Python image 3.12-slim; FastAPI 0.139.2, Uvicorn 0.51.0, psycopg2-binary 2.9.12 |
| AI dependencies | OpenAI 2.45.0, Anthropic 0.117.0, Groq 1.5.0; numpy, embeddings, document and audio helpers |
| Version identity | Frontend package 0.11.9; FastAPI metadata 1.0.0. These are distinct declarations, not a verified suite release |
| Data | PostgreSQL 14 in stacks/postgres.yml; klead, evolution_go_users and evolution_go_auth; operational files in klead_data |
| Schema evolution | Inline CREATE/ALTER/ensure_schema in *_pg_service.py and startup; no conventional migration directory |
| API | Routers for instances, conversations, CRM, auth/admin, assignments, Meta OAuth, billing, media, inbox polls, guide and webhooks; /health exists |
| WhatsApp | Evolution Go image klead-evolution-go:0.7.3-klead1 plus local patches/build scripts; Meta Cloud API |
| External services | Meta Graph/Lead Ads/CAPI/OAuth, Evolution, model APIs, Stripe, SMTP, optional Sentry and Cloudflare Tunnel |
| Jobs | In-process scheduler, follow-up, autosave, CAPI retries, CRM snapshots, agent memory/pattern loops; bulk campaign threads |
| Authentication | JWT via HttpOnly klead_token, role/instance checks, API-key proxy, optional TOTP; secret encryption and revocation persistence |
| Design | Custom app shell and dashboard/frontend/app/globals.css; Tailwind 4; fixed vendor URLs/branding remain in places |
| Containers | Backend, frontend; Compose adds cloudflared; supporting stacks for PostgreSQL, Evolution, Traefik, Portainer and pgAdmin |
| Installation | install.py (SSH-oriented), install.sh, scripts/install-env.py, scripts/update.sh, stacks/*.yml, backup/build scripts |
| Tests | 36 pytest files: webhook, CRM, identity, follow-up, campaigns, ownership, billing, assignments, Meta/CAPI and security |
| License | LICENSE.md reserves rights and describes subscription/SaaS distribution; self-hosted/public-source authorization is not established by this audit |

Primary evidence: dashboard/backend/main.py, requirements.txt, dashboard/frontend/package*.json, AGENTS.md, docker-compose.yml, docker-stack.yml and stacks/. See [KLEAD plan](06-klead-change-plan.md). Do not start the app for a read-only smoke check: startup includes schema creation, backup and webhook synchronization.

## Oferta Ativa

| Area | Observed implementation |
|---|---|
| Product | Telephone prospecting, campaigns, concurrent dialing, agent softphone, transfers, lists, reports and WhatsApp contact/template sidebar |
| Frontend | Static HTML/CSS/JS served by FastAPI; vendored SIP.js in frontend/vendor/sip.js; frontend npm package is a PurgeCSS tool, not a React app |
| Backend | Python 3.11-slim pinned by digest; FastAPI 0.111.0, Uvicorn 0.30.1, aiohttp 3.9.5, aiosqlite 0.20.0, websockets 12.0, bcrypt 4.2.1 |
| Dependencies | requirements.in has nine direct requirements; requirements.txt is a uv-generated Linux/Python 3.11 lock with hashes |
| Data | SQLite contacts/autodialer.db (runtime location); no populated DB in the snapshot; contacts, calls, agents, campaigns, settings, sessions |
| Schema evolution | backend/models.py creates tables and performs additive changes; no migration directory |
| API | backend/main.py plus auth/agents/call services; agent status, campaigns, reports, imports, templates and settings |
| Telephone services | Asterisk, PJSIP, ARI, WebRTC/WSS, SIP trunk, AGI and RTP; image pinned andrius/asterisk@sha256 in Compose/Swarm |
| Authentication | HttpOnly session_token backed by SQLite sessions; role checks admin/manager/agent; bcrypt with legacy password rehash support |
| Design | Plain CSS and HTML, agent.js and admin screens; custom brand/character assets; no shared React component layer |
| Containers | asterisk + backend; Compose also cloudflared; stack uses Traefik and explicit host publishing for RTP |
| Installation | scripts/ofertaativa-deploy.sh, scripts/provision_ofertaativa_r2.ps1, docker-compose.yml, docker-stack.yml, DEPLOY.md |
| Tests | 14 Python test files plus helper/conftest files; npm test is an explicit failing placeholder, not frontend coverage |
| License | Root LICENSE.md reserves rights; frontend/package.json says ISC. Treat this as inconsistent metadata until owner review |

Port map: backend 8000, SIP 5060 TCP/UDP, ARI/HTTP/WS 8088, RTP 10000–10100 UDP. HTTPS/WSS and NAT behavior require real staging tests. Asterisk configs/certificates, persistent SQLite and imports stay module-owned. SIP.js version/attribution must be verified against the vendored artifact; package-lock does not establish its version.

## DMFlow

| Area | Observed implementation |
|---|---|
| Product | Instagram flows, comments/DM automation, inbox, contacts/tags, editor, external automation and workspace administration |
| Workspace | Existing npm monorepo: frontend, backend, worker, packages/db, packages/flow-core and packages/media; keep it nested intact |
| Runtime | engines Node >=20; Docker uses Node 22-alpine |
| Frontend | Next 15.5.28, React 18.3.1, React Flow 11.11.4, Tailwind 3.4.19, TypeScript 5.9.3 locked |
| Backend/worker | Fastify 5.12.8, BullMQ 5.81.4, ioredis 5.11.1, Prisma/client 5.22.0 locked |
| Data | PostgreSQL 16-alpine, Redis 7-alpine, MinIO object storage; separate named volumes |
| Schema evolution | 27 SQL Prisma migration files plus migration_lock.toml; package scripts generate/deploy/dev; Compose migrate also seeds |
| Media | packages/media, FFmpeg in consuming containers; MinIO image built from checksum-pinned source with Go 1.26/Alpine 3.23; Swarm file still uses minio/minio:latest |
| API | Fastify routes under backend/src/routes; /health; Zernio webhook, workspace/contacts/flows, media, magic links and external automation |
| External services | Zernio, model providers, Resend or Gmail SMTP, optionally caller-provided webhook URLs |
| Authentication | Email magic-link, JWT with jti, server-side AuthSession expiry/revocation and workspace checks |
| Design | frontend/app/globals.css, Tailwind 3, UI primitives, theme picker, frontend/lib/theme.ts, docs/09-design-system.md |
| Containers | postgres, redis, minio, migrate, backend, worker, frontend; optional Caddy HTTPS overlay; separate Swarm and Traefik definitions |
| Installation | setup.sh/.ps1, installer/install.py, install.sh/.ps1, prerequisite checks, infra/deploy.sh, scripts/doctor.* |
| Tests | 66 recognized test files; Vitest workspace/integration scripts; npm pretest builds shared packages |
| License | MIT, copyright Ricardo Soares; bundled dependencies and MinIO require their own notices/review |

Historical Mind Rica context confirms the Zernio-only new-connection direction, not a fresh runtime result for this snapshot. No credentials or accounts were used.

## Madison

| Area | Observed implementation |
|---|---|
| Product | Ads review/analysis, reports, alert/rule suggestions, scheduled checks, agent chat and company knowledge |
| Workspace | Existing pnpm workspace with apps/web, apps/server, apps/scheduler, apps/cli, apps/landing; packages/core/config/errors/jobs/chat-tools; infra/worker/sandbox and e2e |
| Runtime | Application requires Node >=24 / web 24.x; pnpm@12.29.0; CLI bootstrap allows Node >=20 |
| Frontend locked versions | Next 16.5.1, React 19.3.1, Tailwind range ^4.3.1, Better Auth 1.7.30; Next range is supplied through pnpm catalog (^16.3.8) |
| Backend/agent | Node/TypeScript HTTP services, scheduler, Claude Agent SDK ^0.3.296, optional Codex/Gemini; shared core and Zernio connectors |
| Data | PostgreSQL image 18; Drizzle ORM locked 0.45.4, pg 8.23.1, 25 SQL migrations; Git-backed company directory and agent state volumes |
| Auth boundary | MADISON_AUTH=local in self-hosted Compose; local-request.ts enforces loopback host/origin/source. Existing cloud code is a separate deployment path |
| Containers | postgres, scheduler, web, claude-code initialization, agent and optional claude-login; YAML anchors provide shared image/environment/volumes |
| External services | Zernio Meta/Google Ads, model providers/CLIs; optional cloud implementations exist but are not the selected single-VPS architecture |
| Jobs and controls | Scheduler checks/routines; human approval for ad changes; agent has shell/file tools and requires separate permissions/network |
| Design | apps/web components/ui (shadcn-derived), ai-elements, Tailwind 4, libs/design-system; landing separate |
| Installation | scripts/setup, scripts/install.sh, apps/cli and compose.build.yaml; startup migrates; company settings/key files are generated later |
| Tests | 757 recognized files across Vitest, node:test, shell/script checks and Playwright e2e; no execution in this phase |
| License/branding | Apache-2.0, NOTICE, THIRD_PARTY_NOTICES.md and TRADEMARK.md. Changed/client-service distribution has explicit branding requirements to review |

Upstream instructions require owner confirmation for ads changes; retain that behavior. Exposing its current self-hosted login through ads.<domain> is not a configuration-only integration.

## Studio

| Area | Observed implementation |
|---|---|
| Identity | Studio 3.0.0; README identifies o-dev-oculto/volktra-editor. Confirmed by Rica as Studio |
| Frontend/backend | Custom HTML/CSS and vanilla Node HTTP server in interface/servidor.mjs; serves 127.0.0.1:4600 and enforces local Host/Origin |
| Runtime | engines >=20; YouTube SQLite module explicitly needs Node >=22.13. README and Windows launchers target Windows 10/11 |
| Locked packages | @huggingface/transformers 3.8.1, ffmpeg-static 5.2.0, Playwright 1.48.2, three 0.170.0 |
| Rendering | FFmpeg, browser frame capture, Canvas/WebGL/three.js, ONNX/Whisper, local voice models and optional GPU; node:child_process integration |
| Data | Project/asset JSON and files, YouTube SQLite in user data folder; runtime additive schema in interface/youtube/armazem.mjs |
| Authentication | Local-request checks; local YouTube session and Google OAuth; no multiuser or imobOS OIDC boundary demonstrated |
| Secrets | interface/youtube/cofre.mjs invokes Windows DPAPI through powershell.exe; not portable to a Linux VPS unchanged |
| Integrations | Google YouTube Data/Analytics, Pexels/Pixabay/Openverse/Wikimedia, local assistant CLIs, optional live/media tools |
| Design | interface/index.html and local styles; separate desktop UX, no React/Tailwind DS shared with other apps |
| Containers/installation | No Dockerfile or Compose; .bat launch/install/update and motor/instalar.mjs, biblioteca/repair/maintenance utilities |
| Tests | 21 *.test.mjs files in interface/testes and interface/youtube/testes; hardware/export tests not run |
| License | GNU AGPL v3 in LICENSE; font/model/voice/media licenses under licencas and related notices; Premium is separate and absent |

Studio's existing render engines are reusable only after a bounded Linux/headless/credential/auth adapter proposal. Do not remove localhost checks, imitate cloud behavior, obtain Premium assets or download models in this phase.

## Environment variables

Only .env.example and Madison's .env.schema were present; no real .env file was found. Names and file/line locations are in the [catalog](environment-catalog.md) and CSV. The runtime/config/script extraction has 163 KLEAD, 59 Oferta Ativa, 47 DMFlow, 421 Madison and 103 Studio distinct names. These include optional/development/install names, not just required production settings. The full broad extraction also includes test/documentation examples and is labeled separately. Dynamic names may escape static extraction.

No values were copied into the generated environment catalogs.

## Licenses, sensitive material and data boundaries

License discovery is not permission to publish. Keep source-license notices separate from application branding, fonts, model weights, copied libraries, images and Premium packs. KLEAD contains two processed-contact files; treat them as potentially personal until manually classified without publishing them. Oferta Ativa includes character/person likeness assets whose distribution rights are not established. KLEAD's prior distribution audit reports historical credential candidates; no Git history exists here to independently verify or remediate them.

A dedicated dependency-license/SBOM and actual advisory scan remains pending a selected immutable source/image revision. The 2,406 resolved lock entries are an inventory of occurrences across lockfiles, not unique dependencies or proof that packages exist in a registry.
