# Risks and incompatibilities

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Date: 2026-12-26. Severity is architectural prioritization, not an exploit score. Source paths below refer to the inventory roots. No runtime attack, credential validation or production check was performed.

| ID | Severity | Evidence | Impact and recommended gate |
|---|---|---|---|
| R01 | Blocking | No root/nested .git metadata in complete initial directory scan | Cannot establish app commit/history/dirty status. Obtain approved histories, verify and compare snapshots before import |
| R02 | Blocking | Public Suite-ImobOS; KLEAD LICENSE.md and OA LICENSE.md reserve rights | Public import needs explicit redistribution authorization and review; local audit authorization is not publication authorization |
| R03 | Blocking | Madison compose.yaml MADISON_AUTH=local; apps/web/libs/auth/local-request.ts; self-hosting.md | Loopback Host/origin/source checks intentionally reject public proxy use. Design an approved server auth adapter before ads subdomain; never disable guards |
| R04 | Blocking | Studio server local Host/origin checks, 127.0.0.1 bind, youtube/cofre.mjs DPAPI, Windows launchers | Cannot serve studio subdomain on Linux unchanged. Implement the confirmed Studio direction through planned portability/auth/worker/persistence adapters |
| R05 | High | PG14 KLEAD stacks; PG16 DMFlow Compose; PG18 Madison Compose, different data mounts | Sharing a cluster without testing risks incompatibility/data loss. Target one tested common PostgreSQL image/tag/digest; retain independent databases/roles/volumes |
| R06 | High | Multiple Traefik definitions, DMFlow Caddy overlay, Cloudflare tunnels, fixed names | Conflicting 80/443 ownership, callbacks or leaked routes. One suite ingress with opt-in per-app adapters |
| R07 | High | Frontend 3000, backend 4000/8000, DB5432 defaults | Blind host publishing collides. Private service DNS/networks and deliberately mapped host ports |
| R08 | High | KLEAD meta_pg_service.py:96 and main.py:3258 | Duplicate event INSERT returns success without inserted/duplicate distinction; downstream work still runs. Add durable idempotent claim/job lifecycle before dual feed |
| R09 | High | KLEAD main.py:3171, 3258; CRM patch loop | Forms seed inbox paused and patch existing leads; they do not automatically create all new CRM leads. Preserve this and make any automatic creation/SDR change explicit |
| R10 | High | KLEAD _seed_meta_form_conversation checks first Meta welcome message per conversation | A second form submission for the same phone may not get a distinct inbox event. Separate lead submission identity from person identity in the planned contract |
| R11 | High | KLEAD campaign_service imported by main.py and routers/instances.py; mixed page tabs | Removing all campaign/queue references could break SDR helpers, roleta, Meta Ads and history. Use classified file/endpoint matrix |
| R12 | High | KLEAD main.py lifespan; DMFlow migrate+seed; Madison scheduler startup migration; OA models.py and Studio armazem.mjs | Starting apps can mutate data/schema or synchronize webhooks. No runtime smoke test during this read-only phase |
| R13 | High | KLEAD docs/security/distribution-audit-2026-11-01.md reports unresolved channel credential/URL handling and historical credential candidates | Prior report is not new exploit verification. Review and resolve in a separately approved security change before team/public distribution |
| R14 | High | KLEAD contatos/processados contains two text files; operational docs and historical report | Possible personal/confidential data. Quarantine from prospective public packaging by reviewed allowlist; do not delete original evidence |
| R15 | High | Madison agent shell, company Git and model credentials; Studio child process/assistant control | Isolate module users, networks and writable folders; preserve Madison approval boundary; no Docker socket/global secrets |
| R16 | High | KLEAD one-replica in-memory state; individual campaign/follow-up threads | Scale-out or process duplication can change behavior. Retain single backend replica and test durable job handling separately |
| R17 | High | OA SIP/RTP/WSS/NAT configs and public media path | HTTP health does not prove working calls. Staging must verify authenticated signaling, bidirectional audio, hangup and configured RTP range |
| R18 | High | Zernio docs require ads-enabled account/scopes and describe delivery/recovery limitations | Instagram connectivity alone does not homologate Lead Ads. Verify actual account/profile/page/form access, quotas and authorized billing |
| R19 | Medium | Next15/16, React18/19, Tailwind3/4, TS5/7; npm/pnpm12 | One lockfile/UI library forced across apps is incompatible with minimal intervention. Keep runtime/build boundaries |
| R20 | Medium | KLEAD/DMFlow latest auxiliary images; KLEAD frontend Dockerfile npm install | Reproducibility incomplete. Later pin selected images and validate lock-respecting builds without mass upgrades |
| R21 | Medium | DMFlow Compose source-built MinIO vs Swarm latest; migrate/seed ordering differs by orchestrator | Compose and Swarm are not interchangeable release definitions. Test one selected deployment path with exact image identities |
| R22 | Medium | No suite installer/Core/IdP/shared DS implementation | Documentation must not advertise a functional distribution. Contract-first new modules and integration tests required |
| R23 | Medium | No installed dependencies, build artifacts or runtime baseline; test scripts may write/build | No test pass/build claim possible. Run relevant existing suites in an isolated approved implementation environment |
| R24 | Medium | OA root proprietary notice vs frontend package ISC; vendored SIP.js attribution; Studio AGPL; Madison trademark/NOTICE | Resolve module/dependency/asset rights separately; keep all notices. No automatic single-license relicensing |
| R25 | Medium | OA likeness/character images; Studio fonts, ONNX/voice models and absent Premium | File presence does not establish distribution rights. Record each asset/model source/license; do not fetch paid/private material |
| R26 | Medium | KLEAD /health described as 200 with postgres=false by prior audit | HTTP success alone is not DB readiness. Installer verifier needs dependency/functional readiness without leaking values |
| R27 | Medium | Individual installers generate secrets, mutate system and may provision overlapping resources | Unified installer needs safe adoption/resume/rollback; do not invoke existing installers during audit |
| R28 | Medium | One-VPS target plus render/ML, agent/model clients, telephony and background jobs | Capacity unknown. Measure representative concurrent workload before committing VPS sizing |
| R29 | Medium | No root ignore configuration or VCS initialization existed; only official reference downloaded | Do not run git add .; build a reviewed public inclusion manifest before any staging. Phase 001 does not alter config |
| R30 | Medium | Existing module CI/workflows assume their own root paths, registries, release/export policies | Copying .github trees under apps does not activate them as root CI. Plan path-scoped root workflows and approved publish permissions later |

## Secret-scan scope

A bounded text heuristic scan recorded [candidate locations](evidencias/sensitive-candidate-locations.json) without values. Most hits are in tests, redaction examples or URL-handling code; they are not confirmed active credentials. No real .env was found in this workspace. This does not certify the archives or inaccessible upstream histories as secret-free.

No scan output containing matched secret strings is stored. A real distribution review must inspect selected source histories, generated build context, files, images, notices and data exclusions with authorized tooling.

## Decisions deferred

Studio identity, Swarm and one suite root domain are confirmed. Resolve lawful public-source scope, source history, common PostgreSQL image/version, public-auth adapters and representative capacity. Prior Zernio work remains outside the KLEAD bulk-only change. Do not replace the approved monorepo requirement with a parallel repository architecture to hide these blockers.
