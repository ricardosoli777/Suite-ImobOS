# Official documentation reconciliation

Date: 2026-12-26. Official source: [Suite-ImobOS commit f3cfd695372854639c037abea214e86ec0e13ca2](https://github.com/ricardosoli777/Suite-ImobOS/tree/f3cfd695372854639c037abea214e86ec0e13ca2).

The repository tree contains 22 blobs: 20 Markdown documents, docs/assets/banner.svg and .gitignore. All were retrieved through read-only GitHub calls. The .gitignore was saved only as a documentation reference. No application code exists in this official revision. Remote commit/tree metadata and blob identities are recorded in [official-source.json](evidencias/official-source.json).

Root README/AGENTS/docs were absent at audit start. They were created locally from this known source with corrections; no pre-existing application documentation was overwritten. Byte-identical originals are retained in original-oficial, verified through Git blob hashes in [official-snapshot-verification.json](evidencias/official-snapshot-verification.json).

## Reconciliation by document

| Official file | Previous statement / assumption | Local current treatment |
|---|---|---|
| README.md | Independent tools; sources elsewhere; Studio repo unconfirmed; foundation only | One modular monorepo, actual local roots, seven audit links, absence of runtime integration |
| AGENTS.md | Master “is not a monorepo of product copies”; work in other repos | One official source monorepo with independent module boundaries; Phase 001 authorization and preservation rules |
| docs/arquitetura.md | Each app keeps its repository/releases; common PG target in diagram | One source tree, isolated complete modules; PG14/16/18 recorded as inventory facts; common PostgreSQL image now required; database isolation/public-auth adapters retained |
| docs/decisoes.md | ADR002 master plus independent repos; common-PG direction | ADR002 superseded by explicit user monorepo request; runtime sharing/test recommendations distinguished |
| docs/inventario.md | Documentation-only stack assumptions and open Studio stack | Actual declared/locked stack matrix and links to filesystem evidence |
| docs/distribuicao.md | Private repo access/runtime artifact discussion | One official source monorepo; public import/rights/data gates; authorized registries remain artifact channels |
| docs/roadmap.md | Implementation in other repositories | History-preserving local import and work inside monorepo after approval |
| docs/identidade-e-dados.md | Shared PostgreSQL target, unknown Studio DB | Separate current majors; retain SQLite; current local-auth constraints explicit |
| docs/modulos/klead.md | Baseline assumptions, comments suggesting CRM/SDR pipeline | Exact bulk-only file/endpoint plan; all SDR/AI/automatic responses/roleta behavior preserved; intake findings are observations, not authorized changes |
| docs/modulos/oferta-ativa.md | SQLite to PG evaluation | Optional later migration, not initial requirement; current runtime/data/licensing evidence |
| docs/modulos/dmflow.md | Stack unverified | Existing nested npm workspace, pinned/locked technologies and ingress/migration side effects |
| docs/modulos/imob-ads.md | Madison origin/runtime/license unverified | Local v0.1.6 declaration, Node24/PG18, loopback-auth gate, notices/branding review |
| docs/modulos/imob-studio.md | No candidate source identified | Studio source confirmed, product named Studio; Linux/VPS/Swarm/persistence adaptation planned |
| docs/modulos/core.md | New proposed module | Explicit absence of source and proposed apps/imobos-core location |
| docs/design-system.md | Initial CSS token proposal | Preserve proposal; token-first package boundary, actual UI version incompatibilities |
| docs/instalacao.md | Installer specification only | Preserve specification; one monorepo, overlapping app installers and no execution clarified |
| docs/integracoes.md | Zernio target and direct Meta fallback | Preserve target; documented API/scopes/version/deduplication constraints and no live calls |
| docs/homologacao.md | All runtime scenarios pending | Still pending; only static preservation/document checks completed |
| docs/seguranca-e-operacao.md | Proposed security/backup controls | Preserve proposal; local audit limits, historical reports and public-import gate explicit |
| docs/visao-e-escopo.md | Independent suite; some modules gated | Preserve product intent; one modular source monorepo, all required modules and confirmed Studio identity and planned VPS adaptation |
| docs/assets/banner.svg | Existing official asset | Copied locally; no new brand or rights claim |
| .gitignore | Official ignore proposal | Snapshot as gitignore.reference.txt only; no root config created |

Active documentation uses the monorepo requirement. References to upstream source repositories, company-data repositories in Madison, or the preserved historical snapshot are provenance/application behavior, not additional official imobOS repositories.

## Local comparison and implementation state

The five archives contain source for the named applications, while official master only contains planning documentation. Differences are documented as observations, not as remote/local source diffs or verified app commits.

No code move/import, dependency change, DB merge/migration, new auth/DS/installer implementation or GitHub publication occurred. Existing KLEAD source docs still describe its bulk sender because the application is unchanged; the suite plan labels its removal as future approved work.

The source code is more specific than old planning assumptions: DMFlow includes Zernio/worker/media/schema, OA remains SQLite, Madison PG18 has local-only auth, and the Studio includes local-file/SQLite/Windows integration. These observations supersede earlier inventory guesses, without changing application contracts.

## Owner clarification — r2

Rica confirmed a common PostgreSQL image target (exact version pending compatibility), the existing Studio source with Studio branding and VPS/Docker Swarm/persistence adaptation, bulk-only KLEAD changes preserving all other behavior, one registered root domain for the complete suite and the product spelling imobOS. Earlier active documents are preserved in [documentation-revisions.json](evidencias/documentation-revisions.json). Original code, archive paths, required attribution and the official source snapshot remain unchanged.
