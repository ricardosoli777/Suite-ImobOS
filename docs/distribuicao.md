# Distribution, versioning and licenses

> Rica aprovou o MP-1.1 e autorizou a MP-002. Consulte o [registro de execução](master-plan/execucao.md) e o [relatório de direitos por aplicativo](master-plan/mp-002-direitos-de-distribuicao.md).

The only official source repository is the modular Suite-ImobOS monorepo. Modules retain independent code/dependencies/releases inside it. Authorized container registries are artifact distribution channels, not alternative official source repositories.

## Current public-source gate

Suite-ImobOS is public. The local KLEAD and Oferta Ativa root licenses reserve rights; DMFlow declares MIT; Madison declares Apache-2.0 plus NOTICE/third-party and trademark conditions; the Studio declares AGPLv3 and has separate assets/model/font/Premium considerations. This inventory does not grant blanket redistribution permission or settle legal compatibility.

Before import/publication, verify source refs, owner authorization, notices, copied code/assets/model licenses and confidential/customer material. Preserve every original source/history; do not silently relicense or change repository visibility. [Risk report](fase-001/04-risks-and-incompatibilities.md)

For Madison-derived changed/client-service distribution, consult TRADEMARK.md and keep original required notices. Branding approval for the suite does not automatically permit using an upstream service mark.

## Artifact model

Proposed: independently built images by module, immutable versions/digests in a suite compatibility manifest, authorized registry access and verified releases. Runtime should not require customer access to confidential development material. Do not publish proprietary binaries without clearing rights either.

Keep module lockfiles and nested workspaces. A suite release records exact app/image identities, runtime requirements, schema changes, tests, known risks, upgrade/rollback and notices. Do not upgrade all dependencies when one app changes.

No app image or executable release was created by Phase 001. No public license was added to the master. The existing docs and [original snapshot](fase-001/original-oficial/README.md) establish provenance for local changes; they are not an instruction to publish audit evidence blindly.
