# imobOS — Phase 001: foundation and static audit

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Date: 2026-12-26. Status: diagnosis delivered; implementation awaits Rica's authorization.

## Deliverables

1. [Application inventory](01-application-inventory.md)
2. [Services and dependencies matrix](02-services-and-dependencies.md)
3. [Modular monorepo proposal](03-monorepo-proposal.md)
4. [Risks and incompatibilities](04-risks-and-incompatibilities.md)
5. [Missing components](05-missing-components.md)
6. [KLEAD change plan](06-klead-change-plan.md)
7. [Implementation roadmap](07-implementation-roadmap.md)

Supporting documents: [environment names](environment-catalog.md), [documentation reconciliation](documentation-reconciliation.md), [evidence index](evidencias/README.md), and [local review](review.html).

## Verified scope

The initial workspace contained five source trees, 3,505 files and 616 directories. Every initial file received a SHA-256 baseline. The five original trees are retained in place. There was no root or nested Git metadata, no node_modules, no virtual environment, and no populated database file in this workspace snapshot. These are filesystem observations, not statements about the owner's other machines or production.

The official repository is [ricardosoli777/Suite-ImobOS](https://github.com/ricardosoli777/Suite-ImobOS), public at inspection. All 22 tracked blobs (20 Markdown documents, banner and ignore reference) were retrieved; README, AGENTS and every official Markdown document were read. Their file identities match the enumerated tree at commit `f3cfd695372854639c037abea214e86ec0e13ca2`. Originals are preserved under [original-oficial](original-oficial/README.md). The local active documentation corrects the previous multiple-repository architecture. No application source was downloaded or replaced.

This is a complete static filesystem inventory and a targeted architectural/dependency audit, not runtime certification, a penetration test, a legal opinion, or an exhaustive semantic review of every source line. All listed technologies are declared or locked versions, not newly installed or tested versions. Containers and external accounts were not started or queried. Existing test suites were inventoried but not executed; their dependencies are absent and installation was prohibited.

## Findings that determine the next phase

- Each application must retain its own dependency boundary, runtime, services, data and business behavior inside one source monorepo.
- PostgreSQL is currently declared as 14 for KLEAD, 16 for DMFlow and 18 for Madison. Target one common PostgreSQL image/tag/digest after compatibility and upgrade/restore validation; preserve independent databases and roles.
- Madison's self-hosted login is intentionally loopback-only. Its existing cloud implementation is not a ready-made VPS SSO adapter.
- Studio uses the confirmed existing source version 3.0.0. It has a Windows credential vault, desktop/browser integration, a local-only HTTP API and no Docker packaging. Rica confirmed this source as Studio; adapt it for the suite VPS/Docker Swarm.
- No imobOS Core, shared design-system package, unified installer, suite integration test harness or unified deployment exists.
- KLEAD bulk sending is interwoven with instance UI and shared helpers. Its form-ingestion code currently seeds the inbox with AI paused; automatic new CRM registration is not the observed behavior.
- KLEAD event logging has a unique event key, but duplicate inserts do not stop downstream processing. This is an audit observation only; ingestion/idempotence changes and dual-provider operation are outside the current bulk-only KLEAD change.
- Public import is blocked until source provenance, rights and sensitive material have been reviewed. Proprietary licenses, Madison trademark requirements, Studio AGPL and assets require separate handling.

## Preservation and authorization

Only root documentation and audit evidence are authored. No source tree is moved or edited; no dependency installation, migration, application import, build, deploy, Git initialization, commit, push, secret rotation or production access is performed. New folder names below are proposals only.

The user's Phase 001 request is the authority for this documentation update and the modular monorepo direction. It does not authorize implementation, publication or third-party spending.

Knowledge recovery at the initial audit: no imobOS note was found in Mind Rica. The project note and checkpoint have since been created and updated with owner clarification r2. The existing DMFlow decision on Zernio-only new Instagram connections was read and used only as historical context; this local snapshot still requires its own verification. The global continuous-learning protocol was read. Its referenced auto-melhoria skill was not found in the searched local skill roots; no substitute workflow was invented.

Final preservation checks and documentation-link checks are recorded in [verification.json](evidencias/verification.json).
