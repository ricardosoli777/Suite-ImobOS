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

## ADR-021 — KLEAD: remoção do Meta OAuth por App, manutenção do modo manual Meta e Zernio v2 com CAPI (27/12/2026)

Decisão explícita de Rica: no módulo **KLEAD** (`apps/klead`), remover da suíte a conexão Meta via **OAuth por App** (routers/meta_oauth.py, services/meta_oauth_service.py, services/meta_oauth_pg_service.py, variáveis `META_OAUTH_APP_ID` / `META_OAUTH_APP_SECRET` / `META_OAUTH_REDIRECT_URI` e controles OAuth do frontend), pois o aplicativo Meta OAuth é particular do titular e não será disponibilizado a outros usuários da suíte.

Decisões complementares aprovadas para a frente `MP-030`–`MP-035`:

- **Manter a conexão manual Meta já existente:** preservar `meta_page_id`, `meta_ad_account_id`, `meta_capi_event_source_id`, `meta_token`, `meta_capi_access_token`, `meta_app_secret` e o motor CAPI direto (`services/meta_capi_service.py`) com normalização brasileira, auditoria (`meta_capi_audit`) e fila de retry.
- **Preservação não destrutiva de banco:** não executar `DROP TABLE meta_connections` nem apagar dados históricos existentes durante a remoção do código OAuth na `MP-031`.
- **Adicionar conexão via Zernio v2 no KLEAD:** suportar entrada de formulários Meta Lead Ads (`lead.received` + reconciliação) e envio opcional de eventos de estágio do CRM para Meta CAPI via `POST /v2/tracking/events`, usando o contrato [infrastructure/contracts/klead-zernio-v2.json](../infrastructure/contracts/klead-zernio-v2.json).
- **Exclusividade de transporte CAPI por instância:** cada instância opera em exatamente um modo (`disabled` | `meta_manual` | `zernio`), impedindo envio duplicado de conversões à Meta.
- **Pré-requisito de conta real:** confirmar na conta real Zernio que o plano e as regras de encaminhamento aceitam tanto os eventos padrão Meta (`Lead`, `Contact`, `Schedule`, `Purchase`) quanto os estágios customizados (`ContatoQuente`, `Visita`).

A `ADR-021` não altera o `Madison` (que continua sendo o módulo responsável por visualizar, auditar e monitorar KPIs/dados de anúncios). Nenhuma edição de código em `apps/klead/` é executada na `MP-030`; a implementação ocorrerá na `MP-031` mediante autorização explícita de Rica.

## ADR-022 — domínio raiz oficial da suíte: imobos.win (27/12/2026)

Decisão explícita de Rica: o domínio raiz oficial da suíte imobOS é **`imobos.win`**. Todos os serviços usam subdomínios dessa mesma raiz (sem compra de domínio por módulo):

| Serviço / Módulo | Registro DNS | URL canônica |
|---|---|---|
| **Core** (Dashboard raiz) | `@` | `https://imobos.win` |
| **Identidade** (Keycloak OIDC) | `auth` | `https://auth.imobos.win` (emissor `https://auth.imobos.win/realms/imobos`) |
| **Conteúdo** (Studio) | `studio` | `https://studio.imobos.win` |
| **Anúncios** (Madison) | `ads` | `https://ads.imobos.win` |
| **Automação** (DMFlow) | `dmflow` | `https://dmflow.imobos.win` |
| **CRM** (KLEAD) | `crm` | `https://crm.imobos.win` |
| **Prospecção** (Oferta Ativa) | `oferta` | `https://oferta.imobos.win` |

Os contratos, o `apps/core` e o instalador mantêm suporte parametrizável (`NEXT_PUBLIC_SUITE_ROOT_DOMAIN` / `<suite-domain>`) para que terceiros que obtiverem a suíte pelo GitHub possam usar o próprio domínio raiz.

**DNS no Cloudflare:** os 7 registros `A` (`@`, `auth`, `studio`, `ads`, `dmflow`, `crm`, `oferta`) devem ser criados com proxy desligado (`DNS only`) para emissão e renovação direta de TLS pelo Traefik na VPS de destino. A criação efetiva dos registros aguarda confirmação do IPv4 da VPS limpa escolhida para hospedar a suíte completa.

## ADR-023 — conexões Zernio ilimitadas (multi-slot 1:N) no CRM/KLEAD (27/12/2026)

Decisão explícita de Rica: alinhar o **CRM (`KLEAD`)** ao padrão de múltiplos slots já existente no **DMFlow** (`ZernioSlot = "primary" | "secondary" | "account-<id>"`), **removendo qualquer limite artificial de conexões Zernio por instância ou workspace**.

- **Relação 1:N sem teto no código:** permitir conectar múltiplas contas/chaves Zernio (ex.: várias contas para diferentes BMs, páginas do Facebook, contas de anúncio, formulários Lead Ads e caixas/DMs autorizadas), cada uma com credenciais criptografadas por Fernet (`zernio_api_key`, `zernio_webhook_secret`) e identificação própria de slot (`primary`, `secondary`, `account-<id>`).
- **Retrocompatibilidade com a `MP-031`:** preservar o slot `primary` espelhando a configuração atual das colunas `zernio_*` existentes, evitando perda de dados ou migração destrutiva.
- **Exclusividade de CAPI preservada:** mesmo com múltiplas conexões Zernio, o envio de conversões (`CAPI`) permanece **exclusivo por `(instance_id, page_id)`** (`disabled` | `meta_manual` | `zernio`), evitando contagem duplicada de eventos na Meta.
- **Governança externa:** o código não impõe limite artificial de conexões; o respeito aos termos de uso e cotas de cada conta externa permanece sob responsabilidade do titular das contas autorizadas.
- **Implementação:** frente própria após aprovação (`MP-032`), mantendo esta decisão separada da `MP-071` e da remoção de disparos em massa (`MP-028`/`MP-029`).
