# imobOS — decision register

Current revision: master plan MP-1.0 proposed / 2026-12-26; Phase 001 r2 audit history retained. User clarifications supersede earlier recommendations. The previous active documents are preserved in [documentation revisions](fase-001/evidencias/documentation-revisions.json); original official documents remain in the [source snapshot](fase-001/original-oficial/docs/decisoes.md).

| ADR | Decision | Status |
|---|---|---|
| 001 | One root domain for the complete suite; dashboard at its apex and all modules on subdomains of that same domain. One VPS hosts the local suite services. | User requirement, explicitly clarified |
| 002 | One modular source monorepo; independent complete applications within it | User-approved direction |
| 003 | crm, oa, dm, ads, studio and auth are subdomains under the suite root, never separately purchased module domains | Naming examples; final root hostname not provisioned |
| 004 | All PostgreSQL services target the same selected container image, version/tag and immutable digest; logical databases and roles remain separate | User-approved target; exact version and compatibility plan pending |
| 005 | Docker Swarm on the suite VPS; shared ingress through application-specific adapters | User-confirmed direction; Traefik configuration and packaging remain implementation work |
| 006 | Remove only KLEAD bulk messaging/campaign execution; preserve all non-bulk behavior. Latest request explicitly adds Zernio/Meta lead-form intake in an independent workstream. | Latest owner scope supersedes the prior Zernio deferral |
| 007 | MailLead excluded | User requirement |
| 008 | Core, shared tokens and identity remain suite-level integration work; no KLEAD business/auth redesign is bundled with bulk removal | Proposed adapters require their own approved implementation scope |
| 009 | DNS/TLS for one suite root and its module subdomains; scoped authorization; manual DNS alternative | No DNS changes performed |
| 010 | Studio is confirmed: reuse the existing source at volktra-editor-main and name the product Studio. Adapt it for Linux/VPS, Docker Swarm, persistence/database, jobs and authenticated subdomain access. | User-confirmed product and adaptation direction |
| 011 | One automated installer for the whole suite, fixed compatible versions, module update/rollback | User requirement; no suite installer exists yet |
| 012 | Preserve original files, histories, existing configuration and independent data/business boundaries; never fuse databases | User requirement |
| 013 | Public source distribution requires provenance, rights/notices and sensitive-data clearance | User requirement; no publication authorized |
| 014 | Continue Phase 001 documentation/planning; source implementation, dependency installation, migration and deployment have not started | Current execution boundary |
| 015 | Product spelling is imobOS; repository identifiers and source provenance retain their exact names | User correction |
| 016 | MP-1.0 consolidates scope in docs/master-plan, 84 task contracts, one task authorization at a time; official Core destination apps/core | Plan proposed, execution not authorized |
| 017 | Common PostgreSQL 18.7 image and Keycloak 26.8.4 proposed; immutable image lock, compatibility and recovery tests block promotion | Technical proposal, not a passed qualification |
| 018 | Official navigation: Conteúdo → Anúncios → Automação → CRM → Prospecção; reuse official existing tokens v0.2 | Current owner requirement |

## Root domain contract

The complete suite has one root DNS domain. The dashboard uses the apex; CRM uses crm.<suite-domain>, Studio uses studio.<suite-domain>, and the other modules use subdomains of that same root. No module requires purchasing a separate registered domain.

The earlier example imobioss.win is illustrative, not a DNS record, hostname selection or registration performed by this work. A person obtaining the suite from GitHub supplies a root domain and VPS for their own copy of the complete suite. This does not create one registered domain per app.

## PostgreSQL contract

Different current PG14/16/18 declarations are audit facts, not the deployment target. The implementation plan must establish one compatible image/tag/digest through per-app schema, driver, upgrade/restore and regression checks. Image standardization does not by itself select one server process or merge databases. Existing SQLite stores require a separately planned, lossless data adaptation if moved to PostgreSQL; no blanket schema conversion or migration is authorized now.

## KLEAD scope and prior proposals

The prior r2 request deferred Zernio. The latest master-plan request explicitly restores Zernio/Meta form intake as mandatory, including durable deduplication and preservation of the current connector until homologation. These are separate task contracts from broadcast removal: MP-027–029 cover bulk removal; MP-030–035 cover intake. Suite OIDC/UI/infra have their own tasks. No automatic-CRM, AI/SDR, billing or first-contact policy change is authorized. See [current master scope](master-plan/01-scope-matrix.md) and [integration contracts](master-plan/06-api-integrations.md).

Source-level observations about form intake do not authorize changing the application's SDR or automatic-response behavior. Preserve all existing non-bulk paths exactly.

## Remaining technical decisions

The master proposes PostgreSQL 18.7 with a registry-verified common digest and per-app compatibility/restore gates; verified source refs/history and lawful distribution scope; Studio Linux/headless/credential/job/database adapter design; public-auth adapters; capacity and backup objectives; final DNS/ingress settings. Studio identity, the Swarm direction, one root domain and bulk-only KLEAD scope are settled and must not be asked again.

## ADR-019 — idioma principal (26/12/2026)

Decisão explícita de Rica: “idioma principal portugues.br”. O imobOS adota português do Brasil (`pt-BR`) como idioma principal de interface, navegação, mensagens, documentação, planejamento e entregas. Aplica-se ao projeto, substituindo a preferência anterior por documentos em inglês. Identificadores/caminhos/APIs/fontes históricas mantêm grafia original. Atualização documental não autoriza editar aplicativos. Outros idiomas são opcionais futuros. Plano/revisão localizados em MP-1.0-pt-BR; execução continua por autorização individual.

## ADR-020 — ferramentas, Gmail e catálogo dinâmico (26/12/2026)

Fonte: Rica autorizou iniciar o fechamento e definiu Gemini por chave AI Studio como principal, OpenAI/Anthropic opções e consulta completa de modelos por chave; descartou o limite de cinco. Definiu retirada do Resend do DMFlow e confirmou opção2, Gmail/senha de aplicativo para links após cadastro. Requisito confirmado; implementação não iniciada. Contas/planos não foram contratados nem consultados com segredo.

MP-1.1-pt-BR incorpora90 tarefas, com6 contratos adicionais e dependências topológicas. Banco comum/SSO/monorepo/domínio/idioma/regras de negócio permanecem. Custos/cotas Google não são presumidos. A extensão para link central e bibliotecas OIDC são propostas sujeitas a origem/licença/compatibilidade; não equivalem a recursos instalados. Histórico em docs/master-plan/_evidence/before-tool-selection.json.
