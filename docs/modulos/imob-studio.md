# Studio — confirmed application and adaptation direction

Rica confirmed that the existing source at volktra-editor-main is the basis of Studio. The user-facing product name is Studio. Original source paths, upstream identifiers, authorship and required license notices remain provenance; they are not the suite product branding.

## Existing engines to reuse

Video editing/rendering, carousels, thumbnails, transcription/voice, asset libraries and YouTube workflows already exist. Preserve these engines rather than reconstructing them. The audited source version is 3.0.0; exact commit is still unverified without Git metadata.

## Approved target

Studio is a module of the imobOS monorepo. Its application services run on the suite's Linux VPS under Docker Swarm, with persistent projects/assets, planned database/persistence adapters, bounded render/transcription jobs and authenticated access at studio.<suite-domain>. It shares the complete suite's root domain and VPS; no separate registered domain is required.

Its current local/Windows architecture is an adaptation task, not a reason to exclude Studio. All PostgreSQL services used by the suite must use the selected common image/tag/digest, with separate Studio databases/roles where needed. Existing SQLite/project data must not be silently converted or merged.

## Implementation work to plan

- Package browser/FFmpeg/ONNX engines for tested headless Linux execution, preserving pinned dependencies until a justified compatibility change is approved.
- Replace Windows-specific credential/desktop integration through a reviewed server adapter; retain authentication, origin checks and least privilege rather than exposing the current local API unchanged.
- Separate authenticated requests from constrained render/assistant workers and persist job/project state with recovery.
- Design project/asset storage and any SQLite-to-PostgreSQL adaptation with ownership, backup, integrity and rollback checks.
- Configure studio.<suite-domain> through the suite ingress and unified installer.
- Verify fonts/model/voice/media licenses and existing AGPL/notice obligations; the absent Premium pack is not automatically acquired.
- Homologate create/edit/export and concurrent resource consumption on the suite VPS.

No source rename, folder movement, container creation, dependency installation or migration was performed in this documentation revision. Implementation awaits its bounded execution phase.

See [inventory](../fase-001/01-application-inventory.md), [monorepo proposal](../fase-001/03-monorepo-proposal.md) and [current decisions](../decisoes.md).
