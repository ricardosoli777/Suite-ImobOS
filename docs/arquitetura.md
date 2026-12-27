# Architecture — modular monorepo

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

The user-approved direction is one modular source monorepo: Suite-ImobOS. Application modules retain their own files, dependency boundaries, business rules, containers, services and data. The old statement that each application keeps a separate official repository is superseded; the original is preserved in the Phase 001 snapshot.

See the [current complete architecture](master-plan/02-architecture.md) and [target infrastructure matrix](master-plan/03-infrastructure-matrix.md). Phase 001 retains the original as-found audit. Canonical Core destination: apps/core.

```mermaid
flowchart TD
  User[User] --> Ingress[One shared HTTPS ingress]
  Ingress --> Core[imobOS Core - absent]
  Ingress --> IdP[Identity adapter - proposed]
  Ingress --> K[KLEAD]
  Ingress --> O[Oferta Ativa]
  Ingress --> D[DMFlow]
  Ingress --> A[Madison - public auth adaptation required]
  Ingress --> S[Studio - Linux/server adaptation required]
  K --> PK[(KLEAD and Evolution isolated PG18.7 databases)]
  O --> SQ[(Oferta Ativa SQLite)]
  D --> PD[(DMFlow isolated PG18.7 database)]
  D --> R[DMFlow Redis]
  D --> M[DMFlow MinIO]
  A --> PA[(Madison isolated PG18.7 database)]
  K --> E[Evolution Go]
  O --> P[Asterisk]
  P --> SIP[External SIP operator]
  K -.planned.-> Z[Zernio API]
  D --> Z
  A --> Z
```

The diagram proposes one common PG18.7 image with isolated logical databases; the actual cluster and compatibility gates are defined in the master plan. It is not a tested deployment. All PostgreSQL services must target the same selected image/tag/digest. Select it through per-app compatibility and upgrade/restore tests; process count does not change database isolation. Never fuse logical databases. Retain SQLite without a mandatory migration.

## Routing and contracts

Core uses the root domain; crm, oa, dm, ads, studio and auth are proposed app/identity subdomains. KLEAD and DMFlow API/callback host requirements must be preserved or adapted explicitly. SIP/RTP uses dedicated protocol routing. One selected ingress should own 80/443; current Caddy, Traefik and tunnel setups cannot be started blindly together.

Core consumes authorized APIs and real module status/metrics, never another module's tables. Proposed module manifests describe version, capabilities, URL, health/readiness and contract version. Missing capabilities are shown as unavailable. Browser navigation uses subdomain URLs, not permanent iframe embedding.

Private networks, credentials, roles and volumes remain module-owned. Webhooks need documented authentication, routing, durable receipt, deduplication, retry and minimized logs. Existing auth/integrations remain until replacement acceptance. Madison/Studio local-only guards must not be disabled to force public exposure.

## Orchestration and capacity

Existing sources include Compose and Swarm definitions. Docker Swarm on the suite VPS is the confirmed direction. Finalize ingress/image/network settings through documented, tested adapters; no runtime deployment has occurred. Develop locally, homologate in isolation and deploy only after authorization.

One VPS must accommodate telephony, agent jobs, inboxes, queues and rendering; capacity/concurrency are unmeasured. No sizing promise, service startup or infrastructure consolidation occurred in Phase 001.

## Single root domain — owner clarification

The product is imobOS. The complete suite has one root registered domain: dashboard at its apex, CRM at crm.<suite-domain>, Studio at studio.<suite-domain>, and other modules on subdomains of that same root. No separate registered domain is purchased per module. Docker Swarm runs the suite on its VPS. A person deploying their own copy from GitHub supplies one suite root domain and the VPS; the installer parametrizes this root and generates the corresponding subdomain routes. No real DNS/domain purchase or hostname provisioning has occurred.
