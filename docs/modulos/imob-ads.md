# Madison / Imob Ads — audited adaptation scope

Local source: madison-main/madison-main. README identifies [zernio-dev/madison](https://github.com/zernio-dev/madison); release 0.1.6 is declared, exact source commit unverified without history.

The existing pnpm12.29 workspace includes Node24 web, agent, scheduler, CLI, landing, core/config/jobs and cloud alternatives. Locked versions include Next16.5.1, React19.3.1 and Drizzle0.45.4; current Compose uses PostgreSQL18. Keep its nested structure inside the proposed apps/madison.

## Required gates

- Recover verified source ref/history, retain notices and review Apache-2.0/NOTICE/THIRD_PARTY_NOTICES/TRADEMARK requirements.
- Preserve analyses, alert/rule suggestions, reports, schedules and human approval before any ad mutation.
- Current self-hosted login is local-only. apps/web/libs/auth/local-request.ts validates loopback Host/origin/source; docs explicitly prohibit placing a public tunnel/proxy before this mode. ads.<domain> requires an approved server-auth adapter, not disabled guards.
- Keep agent shell user/network/filesystem isolated; do not grant it app-database approval credentials or Docker socket.
- Validate Zernio account/scopes/costs and model provider permissions with authorized test accounts.
- Adapt to the selected suite-wide PostgreSQL image using compatibility/restore tests; never merge application databases.
- Apply tokens/SSO only after functional/security baselines and approved adapter design.

See [inventory](../fase-001/01-application-inventory.md), [risks](../fase-001/04-risks-and-incompatibilities.md) and [roadmap](../fase-001/07-implementation-roadmap.md). No source or runtime was changed in Phase 001.
