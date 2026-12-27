# Roadmap

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

[Phase 001 implementation roadmap](fase-001/07-implementation-roadmap.md) contains dependencies and release gates.

1. Phase 001: static inventory and local documentation reconciliation — delivered; sources untouched.
2. Provenance/history and lawful distribution review.
3. Approved modular monorepo import, preserving complete application internals.
4. KLEAD bulk messaging removal only; preserve SDR/AI/automatic responses/roleta and all other existing behavior.
5. One-VPS infrastructure with independent databases and one ingress.
6. App-specific OA/DMFlow/Madison/Studio adapters, public auth and portability.
7. Shared tokens and incremental design adaptation.
8. Core/dashboard and identity integration.
9. Unified installer, adoption/resume/update/rollback.
10. Capacity, recovery, distribution review and authorized release.

All implementation phases require Rica's authorization; the current request covers diagnosis and documentation only. Module changes take place inside the one monorepo after an approved import. Upstream repositories serve provenance/update purposes only.

Madison/Studio are required targets, but their unresolved authentication/portability/rights gates are not represented as completed integrations. No deadlines, VPS sizing or prices are asserted without evidence.
