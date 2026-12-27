# Technical inventory

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

The Phase 001 audit replaces the previous documentation-only assumptions with a static local inventory dated 2026-12-26.

| Application | Verified source stack | Database / runtime constraints |
|---|---|---|
| KLEAD | Next16.2.10/React19.2.4; Python3.12/FastAPI0.139.2 | PG14, Evolution Go, single backend replica |
| Oferta Ativa | HTML/CSS/JS/SIP.js; Python3.11/FastAPI0.111.0 | SQLite, Asterisk, SIP/RTP/WSS |
| DMFlow | Next15.5.28/React18.3.1; Node22/Fastify5.12.8 | PG16/Prisma5.22, Redis7/BullMQ, MinIO/FFmpeg |
| Madison | Node24/pnpm12.29; locked Next16.5.1/React19.3.1 | PG18/Drizzle0.45.4, agent and scheduler; local-only auth |
| Studio | Studio3.0; Node/HTML/Playwright/FFmpeg/three/ONNX | Files/YouTube SQLite, Windows DPAPI; not server-packaged |
| Core | No code found | Proposed module |
| Shared DS | Official packages/design-system foundation v0.2 confirmed in latest remote revision; no local application adoption | Reuse existing tokens and module primitives |
| Installer | No unified implementation found | Existing per-app installers only |

Versions are declarations/lockfile values, not installed or tested software.

Complete evidence and detail: [applications](fase-001/01-application-inventory.md), [services/dependencies](fase-001/02-services-and-dependencies.md), [environment names](fase-001/environment-catalog.md), [missing components](fase-001/05-missing-components.md), [source/test manifests](fase-001/evidencias/README.md).

All 3,505 initial files were hashed. No local Git metadata exists; exact source commits, branches and local differences cannot be established yet. No dependency installation, runtime test or migration was executed.
