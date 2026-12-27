# Modular monorepo proposal

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Status: proposed layout; repository choice and module independence are user-approved requirements. No source movement or import has occurred.

## Proposed structure

```text
Suite-ImobOS/
  README.md
  AGENTS.md
  apps/
    klead/                 # complete existing KLEAD tree
    oferta-ativa/          # complete existing Oferta Ativa tree
    dmflow/                # existing npm workspace, retained intact
    madison/               # existing pnpm workspace, retained intact
    studio/                # confirmed Studio source; VPS/Swarm adaptation planned
    imobos-core/           # new module; currently absent
  packages/
    design-system/         # versioned tokens/assets; adapters per UI
    contracts/             # optional approved module/API schemas
  infrastructure/
    ingress/               # single shared Traefik/TLS deployment
    orchestration/         # module adapters, versions, network policy
    databases/             # isolated PG instances/databases and SQLite ownership
    storage/
    observability/
    backup/
  installer/
    preflight/
    plan/
    apply/
    verify/
  docs/
    modulos/
    fase-001/              # this audit and original official snapshot
    decisions/
    operations/
  tests/
    contracts/
    integration/
    installation/
    restore/
  third-party/
    provenance/            # approved refs, source/license/patch attestations
    notices/               # original notices preserved in modules as well
```

These paths are not created as application skeletons in Phase 001. Existing tests, migrations, scripts, assets, Dockerfiles and dependency files stay under each module. Root tests supplement module tests.

## Source mapping for later import

| Current source tree | Proposed destination | Constraint |
|---|---|---|
| KLEAD-main/KLEAD-main | apps/klead | retain all files and approved history, inspect personal/operational material before public import |
| ofertaativa-main/ofertaativa-main | apps/oferta-ativa | retain static frontend, SQLite and Asterisk structure |
| DmFlow-main/DmFlow-main | apps/dmflow | retain npm workspace, package-lock and relative Docker build context |
| madison-main/madison-main | apps/madison | retain pnpm workspace/catalog, lock, NOTICE and patches; resolve branding/public-auth first |
| volktra-editor-main | apps/studio | confirmed Studio mapping; Linux/Swarm/persistence adaptation and AGPL/asset review |
| No source | apps/imobos-core | new development only after approval |
| No shared package | packages/design-system | tokens first; do not merge frontend dependency trees |

The outer *-main wrappers can be omitted in the imported monorepo tree only after an approved import procedure. Existing workspace folders and their snapshots are not deleted or renamed.

## Dependency and release boundaries

A source monorepo does not require a single package manager or lockfile. Run commands with working directories set to each application. Keep npm in DMFlow/KLEAD, pnpm12 in Madison, Python locks per backend, and Studio's pinned packages. Preserve nested apps/packages path relationships.

Use per-module images and independently pinned release identities, with a separate suite compatibility manifest. CI triggers by changed path and runs affected module checks plus relevant contract tests. No root npm workspace, forced version alignment, shared node_modules or root package override is needed for initial import.

Each module owns its containers, jobs, secrets, databases, migrations and business rules. Shared infrastructure supplies explicit endpoints; it does not absorb application tables, authentication logic or SDK configuration.

## One VPS and subdomains

| Public host | Role | Current compatibility |
|---|---|---|
| <domain> | imobOS Core | absent |
| crm.<domain> | KLEAD frontend | deployment adapter needed; API/callback host must be resolved |
| oa.<domain> | Oferta Ativa | HTTP/WSS adapter plus separate SIP/RTP |
| dm.<domain> | DMFlow frontend | API build URL/callback adapter needed |
| ads.<domain> | Madison-derived module | blocked by local-only authentication |
| studio.<domain> | Studio | confirmed source is currently Windows-local; VPS/Swarm adaptation planned |
| auth.<domain> | future IdP | provider and module clients unselected |

Use one ingress, module-specific private networks and persisted volume ownership. Target one common PostgreSQL image/tag/digest, with independent databases/roles. Current PG14/16/18 and SQLite are inventory facts, not final deployment choices. Plan any lossless SQLite adaptation separately; never fuse databases.

A single VPS is a target constraint, not a measured capacity guarantee. Inventory CPU, RAM, disk/IOPS, media volume, simultaneous calls, workers and render/transcription concurrency. Limit rendering concurrency so it does not starve inbox, Redis, PostgreSQL or RTP. Do not promise a minimum VPS size without representative load tests.

## Installer approach

One suite command eventually performs preflight → plan → approved apply → verify. It calls versioned module adapters, not each existing installer blindly. Individual installers currently provision overlapping ingress/databases, may run migrations and have differing assumptions.

The installer must preserve pre-existing configurations and installations, distinguish owned resources, detect port conflicts, keep per-module state, back up before schema changes, support resume and report partial failure. DNS/TLS creation and downloads/spending require the applicable owner authorization.

## History and public distribution

There is no local Git history to merge. Before implementation, recover approved upstream refs and full histories into an isolated preservation location, verify refs/object integrity, create a verified bundle or equivalent archive, compare file hashes with these snapshots and preserve local differences. Choose and approve a history-preserving import method before consolidation; do not squash source history by default and do not remove .git metadata.

One official source monorepo is the desired end state. External upstream repositories are provenance/update references, not parallel official imobOS repositories. A registry for authorized build artifacts is not another source repository.

The official monorepo is public. Some source licenses reserve rights and some local files may be personal or confidential. Import/publication remains blocked until rights and data are cleared. Do not resolve this by silently changing repository visibility or publishing private code. Preserve the local trees while the owner chooses a lawful distributable scope.

## Rollback

This phase is documentation-only and preserves remote originals. Later import and packaging should be reversible through verified source archives, module tags/images and explicit mapping. Runtime rollback also needs compatible schema/data restoration; reverting a Git commit alone does not restore databases.

## Single root domain — owner clarification

The product is imobOS. The complete suite has one root registered domain: dashboard at its apex, CRM at crm.<suite-domain>, Studio at studio.<suite-domain>, and other modules on subdomains of that same root. No separate registered domain is purchased per module. Docker Swarm runs the suite on its VPS. A person deploying their own copy from GitHub supplies one suite root domain and the VPS; the installer parametrizes this root and generates the corresponding subdomain routes. No real DNS/domain purchase or hostname provisioning has occurred.
