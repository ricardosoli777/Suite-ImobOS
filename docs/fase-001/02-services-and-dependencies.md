# Services and dependency matrix

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Date: 2026-12-26. These are declared deployment definitions, not running-service observations. Paths are relative to each application's actual source root in the inventory.

## Runtime topology

| Owner | Service | Current runtime/image | Dependencies | Data/side effects | Default port / exposure |
|---|---|---|---|---|---|
| KLEAD | frontend | Node 20-alpine, Next 16.2.10 | backend | server-side API-key proxy | 3000 internal, Traefik in Swarm |
| KLEAD | backend | Python 3.12, FastAPI | PG, Evolution or Meta, AI, optional SMTP/Stripe | schema initialization, threads, inbox/CRM | 8000 internal |
| KLEAD | PostgreSQL | postgres:14 | volume/network | klead and Evolution databases remain distinct | 5432 internal |
| KLEAD | Evolution Go | klead-evolution-go:0.7.3-klead1 | evolution_go_users + evolution_go_auth | sessions/messages/config and webhooks | inspect stacks/evolution-go.yml; service port 4000 configured there |
| KLEAD | scheduler/follow-up | backend process | backend state, PG, outbound provider | autosave, CAPI retry, individual follow-up | no standalone port; one backend replica |
| KLEAD | cloudflared | latest in Compose | backend, customer tunnel | external ingress | outbound tunnel; not required in target |
| KLEAD optional | pgAdmin / Portainer | latest images | PG / Docker socket | privileged administration | 80 / 9000 internal per stacks, do not expose by default |
| Oferta Ativa | frontend + backend | Python 3.11, FastAPI/static files | SQLite, Asterisk | contacts/autodialer.db, reports and imports | 8000 internal |
| Oferta Ativa | Asterisk | digest-pinned andrius image | SIP operator, mounted configs/certs/AGI | calls, CDR, queues and agent registrations | 5060 TCP/UDP; 8088 HTTP/WS; 10000–10100 UDP RTP |
| Oferta Ativa | cloudflared | 2026.7.3 default | backend | external ingress | outbound tunnel; target adapter should use common ingress |
| DMFlow | frontend | Node 22, Next 15.5.28 | backend | NEXT_PUBLIC_API_URL built into frontend | loopback host 3000 → container 3000 |
| DMFlow | backend | Node 22, Fastify 5.12.8 | PG16, Redis, migrate, SMTP/Zernio | auth, flows, webhook, object metadata | loopback host 4000 → container 4000; /health |
| DMFlow | worker | Node 22, BullMQ | PG16, Redis, migrate, Zernio, storage, FFmpeg | jobs, retries, automation execution | no published port |
| DMFlow | migrate | backend build | healthy PG | Prisma migrate deploy AND seed | one-shot; never execute during diagnosis |
| DMFlow | PostgreSQL | postgres:16-alpine | named volume | dmflow data and Prisma schema | 5432 internal |
| DMFlow | Redis | redis:7-alpine | named volume | BullMQ queues | 6379 internal |
| DMFlow | MinIO | source-built in Compose; latest in Swarm | named volume | media objects | 9000 S3 internal; console 9001 loopback in Compose |
| DMFlow optional | Caddy | caddy:2-alpine | frontend/backend | certificates/config | 80/443 host, conflicts with shared ingress |
| Shared candidate | Traefik | KLEAD v3.5.3 / DMFlow v3.5 | Docker/Swarm network, TLS state | ingress/certificates; separate existing definitions | 80/443 TCP public |
| Madison | web | web image 0.1.6 default, Node 24 | scheduler, PG18, Zernio | setup/auth/UI; local-only mode | loopback host/container 3000 default |
| Madison | scheduler | same web image via YAML anchor | PG18, agent/Zernio | database migration on startup, scheduled checks/routines | 8788 internal |
| Madison | agent | agent image 0.1.6 | claude-code initializer, company/state, Zernio/model | restricted shell/agent callbacks, writes approved company changes | 8787 internal |
| Madison | claude-code | initialization service, agent image | writable code/SDK volumes | populates code/SDK volumes | no published port |
| Madison optional | claude-login | agent image | agent, claude-code | provider subscription login flow | service 8789 internal; 28470–28477 loopback → 8790–8797 |
| Madison | PostgreSQL | mirror.gcr.io/library/postgres:18 | madison_postgres volume | Drizzle and auth/jobs/rules | loopback 5432 host by default |
| Studio | HTTP UI | vanilla Node, Windows desktop | filesystem, local APIs/assistants | local process control | 127.0.0.1:4600 |
| Studio | render/transcribe | browser + FFmpeg + ONNX | model/font/asset libraries, optional GPU | project/media/work files | child processes, no standalone port |
| Studio | YouTube module | node:sqlite, Google OAuth, DPAPI | Windows user context, Google APIs | SQLite + credential vault | same local server/callback |
| imobOS | Core, IdP, unified installer | absent | approved future adapters | no implementation yet | root/auth subdomains proposed |

Image tags are mutable unless a digest is shown. No image was pulled. The source-built MinIO checksum and Evolution patches are part of application provenance; preserve them.

## Port collisions and ingress plan

- 3000 overlaps KLEAD, DMFlow and Madison frontend defaults. 4000 overlaps DMFlow API and Evolution. 8000 is used by both Python apps. These are harmless inside separate networks but conflict if blindly published onto one host address.
- 5432 may be published by Madison while other DB defaults refer to the same host port. Do not point all apps to it. Keep independent database URLs, roles, networks and volumes.
- Two existing Traefik definitions plus optional Caddy can compete for 80/443. Select one suite ingress after adapter review; do not start the individual installers together.
- KLEAD expects distinct DOMAIN_API / DOMAIN_APP / DOMAIN_LOGIN / DOMAIN_PLANS, and DMFlow installer expects panel/API subdomains. Proposed suite routing may need api.crm and api.dm, or host/path dispatch with callbacks tested. “Each app has a subdomain” does not imply every current API already shares that host.
- SIP/RTP is a separate protocol path. Asterisk 8088/ARI should remain internal where possible; expose only the authenticated WSS route needed by the softphone, with NAT/certificates verified. Preserve current RTP range.

## Infrastructure reuse decision

| Resource | Recommendation | Condition |
|---|---|---|
| One VPS, Docker engine, ingress, TLS and monitoring | Reuse through suite orchestration | Compatible versions, least privilege, resource measurement |
| PostgreSQL services | One common image/tag/digest | User-approved target; select version through per-app schema/driver/upgrade/restore/regression tests, preserving database isolation |
| PostgreSQL logical databases | Always independent | Separate roles and privileges; no table/database fusion |
| SQLite | Keep Oferta Ativa and Studio databases local to their module | No PostgreSQL migration is required for initial composition |
| Redis | DMFlow-owned initially | Share only after ACL/prefix/job/retry/eviction compatibility; no second current consumer proven |
| Object storage | DMFlow-owned MinIO initially | Other apps may adopt independent buckets/credentials through approved adapters; do not move files automatically |
| FFmpeg/browser/runtime libraries | Package per consumer/container | Do not create one shared binary volume across incompatible platforms |
| Zernio | Reuse contracts and connection UX patterns | Accounts/profiles/scopes and secrets remain explicitly authorized and routed |
| SSO | Plan OIDC with module-specific clients | Current auth models differ; preserve originals until tested migration |
| Design | Share tokens/assets first | React 18/19, Tailwind 3/4 and non-React UIs prevent a universal component drop-in |
| Application business logic | Remains private to its module | Core uses authenticated APIs, never cross-app SQL |

## Dependency duplication

[Duplicate direct-dependency declarations](evidencias/duplicate-dependencies.json) list 28 repeated package names across applications. Repeated declarations within a nested workspace are also retained. This is not 28 redundant installations requiring deletion.

| Group | Examples | Action |
|---|---|---|
| React/Next | DMFlow React 18/Next15; KLEAD React19/Next16.2; Madison React19/Next16.5 | Keep separate lockfiles/build contexts |
| Tailwind | DMFlow 3; KLEAD 4; Madison 4 with different locked/toolchain versions | Share CSS token semantics, translate consumption locally |
| Python HTTP/crypto | FastAPI, Uvicorn, multipart, bcrypt differ | Retain per-app Python images/locks |
| TS and tooling | DMFlow/KLEAD TS5; Madison TS7; npm vs pnpm12 | No root-level override, hoisting or forced upgrade |
| UI helpers | clsx, Lucide, class-variance-authority, tailwind-merge, React Query | Candidate reuse after API/version/license validation |
| Shared service clients | AI, SMTP, Zernio | Prefer interface reuse, not copying encrypted secrets or vendor tokens |

See [all direct declarations](evidencias/direct-dependencies.json) and [2,406 resolved lock occurrences](evidencias/resolved-dependencies.json). Transitive packages were inventoried, not installed or audited for live advisories.

## APIs, webhooks and service ownership

| Module | Inbound interface | Outbound dependency | Preserve / planned change |
|---|---|---|---|
| KLEAD | /webhook/{instance_id}, /webhook/meta[-whatsapp] | Evolution/Meta messaging | preserve |
| KLEAD | /webhook/meta-leads and /webhook/meta-forms | Graph API detail fetch | preserve until cutover homologation |
| KLEAD | billing webhook | Stripe | preserve; SaaS/self-host business decision separate |
| KLEAD | Prior Zernio webhook proposal (not implemented) | Zernio Meta Ads/Lead Forms | Deferred separate integration; excluded from bulk-only removal |
| DMFlow | routes/webhooks.ts and Zernio services | Zernio messaging/comments, external HTTP actions | preserve tenant/account mapping and job state |
| Madison | setup/connect/auth, callbacks, scheduler RPC | Zernio/model providers | preserve human approval and agent isolation |
| Oferta Ativa | authenticated HTTP and Asterisk events | ARI, SIP operator, WebRTC | preserve call lifecycle |
| Studio | local HTTP + Google callback | Google and local CLIs | not safe for subdomain exposure unchanged |

[Route extraction](evidencias/routes.json) is a navigation aid for common Python/Fastify literal declarations, not a generated OpenAPI contract; Next filesystem routes, mounted prefixes, dynamic routes and other server styles are covered by the full file catalog and targeted review.
