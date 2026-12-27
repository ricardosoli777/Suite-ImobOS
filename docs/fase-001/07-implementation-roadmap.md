# Implementation roadmap

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Status: proposal for approval, no estimated dates or spending commitments. All phase gates are future evidence requirements unless explicitly marked complete.

| Phase | Work | Dependencies | Acceptance and rollback |
|---|---|---|---|
| 001 — complete static diagnosis | Local inventory, official-doc reconciliation, dependency/service maps, KLEAD impact plan | User request, local source and official docs | All initial file hashes preserved; docs linked; no app changes |
| 002 — provenance and distribution readiness | Verify origins/refs, obtain/preserve Git histories, compare snapshots, resolve private/public rights, model/font/asset notices | Owner's lawful distributable scope; Studio VPS/Swarm adaptation plan | Verified history archives and differences, per-module distribution manifest; retain all original snapshots |
| 003 — approved monorepo import | Import complete modules under apps while preserving histories, lockfiles and internal structure; module-scoped build/CI adapters | 002 and explicit implementation authorization | Per-module diffs and builds match approved baselines; revert import without deleting archives/data |
| 004 — KLEAD change | Reversible bulk disable and narrow removal only; every non-bulk behavior preserved | 003 or approved isolated workspace with verified KLEAD revision | No reachable bulk execution; SDR/AI/automatic responses/roleta and history intact; denied bulk APIs and nonregression; application-code rollback |
| 005 — one-VPS infrastructure | Single ingress, separate networks/data, pinned images, secrets, health/readiness, backup adapters | Verified module images and network map | No port conflicts or cross-database access; one common PostgreSQL image/tag/digest, independent databases/roles; compatibility and restore tested |
| 006 — application adapters | OA SIP/WSS/NAT; DMFlow media/jobs/callbacks; Madison server-auth and agent isolation; confirmed Studio Linux/headless/auth/credential bridge | Explicit per-module adapter/security approval, representative VPS | Call/DM/ads-analysis/export scenarios with synthetic/authorized accounts; module-level rollback |
| 007 — shared design system | Versioned CSS tokens/assets and local adapters; incremental screens | Approved visual direction, module baseline | Accessibility and behavior preserved across React and static UIs; per-module theme rollback |
| 008 — Core and identity | Dashboard, module manifest/status and metrics APIs; IdP and module-specific clients; retain emergency original login | Approved contracts/auth design and 006 | Real authorized metrics, offline handling, RBAC/session/logout tests; auth migration rollback |
| 009 — unified installer | Preflight/plan/apply/verify; explicit existing-install adoption; DNS/TLS/roles/volumes/migrations/versions | 005–008 and lawful artifacts; authorized provisioning | Clean install, repeat/resume, partial failure and update/rollback tests on one VPS |
| 010 — release | Capacity, recovery, secret/license/SBOM/image review, complete integration acceptance, operational guides | All enabled modules pass their gates | Authorized release only; signed/pinned manifest and tested restore; no production deployment implicit |

Core, tokens and deployment contracts may be designed while module adapters are investigated, but no source implementation begins under the Phase 001 authorization.

## KLEAD release acceptance

No bulk UI/API execution; safe stop and history preserved. SDR, AI, automatic responses, WhatsApp, inbox, CRM/funnel, roleta, individual follow-up and all other existing behavior remain unchanged. No Zernio/provider/ingestion/schema/auth/billing redesign is bundled with this removal.

## Full-suite acceptance

Each enabled app has its own subdomain and functional backend authorization. All local application services run on one measured VPS. Banks/databases stay separate, secrets remain out of source/logs and every external integration uses explicitly authorized accounts. Installation is one idempotent automated flow; an unavailable module does not corrupt another's data.

Madison and Studio remain required named modules in the target layout. A smaller staged rollout can be approved, but it must not be described as the completed suite.

## Decisions needed before their dependent implementation

1. Studio identity is settled; complete its Linux/VPS/Swarm/persistence adapter plan.
2. Establish permitted source/public distribution scope and resolve module/asset notices without changing repository visibility silently.
3. Select verified source refs and approve history-preserving import.
4. Implement only broadcast removal when execution is authorized; preserve all SDR/AI/automatic-response and other existing paths.
5. Approve server authentication/credential adapters for Madison and Studio before exposing their subdomains.
6. Keep prior Zernio research as a separate future integration, not a bulk-removal prerequisite.
7. Select a compatible common PostgreSQL image and measured VPS sizing; Swarm and one suite root domain are settled.

These are future implementation decisions, not requests to interrupt the authorized documentation work. No immediate voice/permission gate was needed to finish this phase.
