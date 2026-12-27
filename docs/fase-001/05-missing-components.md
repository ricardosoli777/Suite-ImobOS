# Missing components and retrieval decisions

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Date: 2026-12-26. “Missing” distinguishes absent implementation, intentionally generated runtime state and external dependencies. No existing application was rebuilt or replaced.

| Component | Evidence/status | Origin | Action this phase / next gate |
|---|---|---|---|
| Official README, AGENTS, docs and banner in workspace | Initially absent; repository exists remotely | Official Suite-ImobOS commit f3cfd695372854639c037abea214e86ec0e13ca2 | Retrieved all 22 blobs to original-oficial; active documentation corrected locally |
| Root official ignore file | Initially absent | Same official commit | Stored as gitignore.reference.txt only; no config overwrite or Git setup |
| Official application sources in master | Official tree contains only docs/assets/ignore | Official tree enumeration | No absent app code exists there to fetch |
| imobOS Core | No source tree or implementation | Not supplied by official repo | Needs new approved module; no download invented |
| Shared Design System implementation | Initial token proposal only | Official docs/design-system.md | Needs approved token package; existing UI code preserved |
| Suite infrastructure composition | App-specific Compose/Swarm files exist; no unified adapter | No implemented suite origin | Plan common ingress and module-owned data; no configs generated |
| Unified installer | Absent; individual installers exist | No suite installer in official tree | Specify adapters and idempotence; no install commands advertised |
| Unified integration/install/restore tests | Absent | No suite test harness in official tree | New testing scope after implementation approval |
| Central identity / OIDC | Absent | No IdP chosen | Decide provider/adapter later; preserve original auth |
| Five application Git histories | No .git/.gitmodules/worktree markers | Owner apps need verified origin; Madison/Volktra README identify upstreams | Do not pretend a ZIP is a history-preserved import. Recover approved refs separately after distribution/history review |
| KLEAD Zernio adapter and signed webhook | No Zernio implementation found in KLEAD source scan | External API docs confirmed, but adapter source does not exist | Separate future integration, excluded from the KLEAD bulk-removal scope; no SDK installed |
| KLEAD durable lead/job idempotence contract | Existing event unique key does not control downstream processing | Existing code | Planned additive schema/state and tests; no migration |
| Evolution Go upstream source | KLEAD includes build script/patches and a runtime stack, not a full upstream checkout | build-evolution-go-redacted.sh fixes an upstream source revision | External build prerequisite; not a missing KLEAD source replacement. No build/download this phase |
| Runtime dependencies | No node_modules/venv | Existing lockfiles and image recipes | Deliberately not installed, as instructed |
| Images/binaries | Docker recipes/versions exist; images not inspected or pulled | Registries and build recipes | Must verify digest, provenance, availability and rights at build gate |
| Real .env / generated credentials | None found, examples/schema only | Customer installation output | Correctly absent from source; do not fetch credentials |
| Operational databases | No .db/.sqlite/.sqlite3 snapshot present | Runtime-owned data | Do not download production data or initialize DBs |
| Madison company directory / local setup state | Example company exists; real customer company is installation data | examples/company and scripts/setup | Runtime content, not missing public source; preserve separation |
| Studio identity | Existing source confirmed as Studio by Rica | Audited source/upstream retained as provenance | Settled; plan Linux/VPS/Swarm/persistence adaptation |
| Studio server/Linux packaging | No Docker/OIDC adapter; DPAPI Windows dependency | No server-ready implementation supplied | Product/portability/auth proposal required |
| Studio Premium kit | Absent; documented optional paid pack | Not authorized for retrieval | Not required for baseline free app; do not download |
| Studio model/font payloads | Some runtime models/fonts are installer-managed; ONNX file exists | Installer/model/license manifests | Do not install or fetch models/fonts; validate rights and approved required subset later |
| Capacity and functional baseline | No current suite deployment/test evidence | Not available locally | Pending isolated staging with approved resources and synthetic data |

## What was downloaded

Only the confirmed official repository's documentation/support blobs were retrieved, without overwriting any pre-existing source or configuration. Immutable file identities and URLs are in [official-source.json](evidencias/official-source.json). This was retrieval through read-only GitHub APIs, not clone/pull or source publication.

No independent application folder was incomplete merely because a generated database, secrets file, model cache or dependency installation was absent. No additional executable component had both a verified missing role and a cleared immutable distribution source sufficient to justify downloading it now.

## Limits and next steps

An upstream URL in a README confirms a claimed origin, not byte equivalence to this local snapshot or permission to publish the entire local tree. Exact source refs remain unverified. Resolve provenance by approved ref retrieval and file comparison, retaining local differences. Do not replace current files with latest upstream archives.
