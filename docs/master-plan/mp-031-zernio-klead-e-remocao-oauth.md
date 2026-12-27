# MP-031 — Remoção do Meta OAuth por App e integração Zernio v2 no KLEAD

**Executada e validada localmente (sem Docker).** Implementa a **[ADR-021](../decisoes.md#adr-021--klead-remoção-do-meta-oauth-por-app-manutenção-do-modo-manual-meta-e-zernio-v2-com-capi-27122026)** e o contrato canônico [klead-zernio-v2.json](../../infrastructure/contracts/klead-zernio-v2.json) em dois commits separados no branch `main`:

- **Commit 1 (remoção Meta OAuth por App):** `583f10c` (`583f10c1fa7a948f960b088739f5f020812165a3`)
- **Commit 2 (integração Zernio v2 + UI):** `672c866` (`672c866ab2fc45e610ffc4635b5d8242c9561b78`)
- **Evidência estruturada:** [mp-031-verification.json](_evidence/mp-031-verification.json)

## 1. Remoção do Meta OAuth por App (Commit 1 — `583f10c`)

- **Arquivos removidos (5):**
  - `apps/klead/dashboard/backend/routers/meta_oauth.py`
  - `apps/klead/dashboard/backend/services/meta_oauth_service.py`
  - `apps/klead/dashboard/backend/services/meta_oauth_pg_service.py`
  - `apps/klead/dashboard/backend/tests/test_meta_oauth_instance_scope.py`
  - `apps/klead/dashboard/backend/tests/test_meta_oauth_refresh.py`
- **Backend desacoplado mantendo modo manual Meta (5):** `main.py`, `routers/instances.py`, `routers/webhook.py`, `services/meta_capi_service.py` e `services/outbound_routing.py`.
- **Testes atualizados/criados:** atualizados `test_meta_ads_explorer.py`, `test_meta_capi_transport_independence.py`, `test_meta_graph_v27.py`, `test_meta_webhooks.py` e `test_outbound_routing.py`; criado `tests/test_meta_oauth_removed.py` (2 testes de regressão).
- **Preservação obrigatória:**
  - **Banco não destrutivo:** nenhum `DROP TABLE meta_connections` foi executado.
  - **`crypto_utils.decrypt_field_for_user` preservado** (necessário para o 2FA TOTP em `services/auth_service.py`).
  - **Modo manual Meta preservado** (`meta_page_id`, `meta_ad_account_id`, `meta_capi_event_source_id`, `meta_token`, `meta_page_access_token`, `meta_capi_access_token`, `meta_app_secret`, webhooks manuais e CAPI direto).
  - Prefixo defensivo `"META_OAUTH_"` mantido em `routers/crm.py:1004` (`_PROTECTED_CONFIG_PREFIXES`) para impedir exposição acidental.

## 2. Integração Zernio v2 (Commit 2 — `672c866`)

- **Novos módulos backend:**
  - `apps/klead/dashboard/backend/services/zernio_service.py`: verificação HMAC-SHA256 Standard Webhooks v1 (`webhook-id`, `webhook-timestamp`, `webhook-signature`), normalização de `lead.received`, deduplicação em memória + suporte opcional a PostgreSQL e `pending_binding`, cliente `GET /v2/accounts`, envio `POST /v2/tracking/events` para os 6 estágios do CRM com DDI `55` e helper `resolve_capi_transport`.
  - `apps/klead/dashboard/backend/routers/zernio.py`: 6 rotas:
    - `GET /integrations/zernio/status/{instance_id}`
    - `PUT /integrations/zernio/config/{instance_id}`
    - `GET /integrations/zernio/accounts/{instance_id}`
    - `PUT /integrations/zernio/bindings/{instance_id}`
    - `DELETE /integrations/zernio/config/{instance_id}`
    - `POST /integrations/zernio/webhook`
  - `apps/klead/dashboard/backend/tests/test_zernio_integration.py` (4 testes cobrindo configuração/status/vínculos/desconexão, segurança/deduplicação/shadow/aceite do webhook, exclusividade de CAPI e payload dos 6 estágios).
- **Persistência e criptografia:** 8 colunas aditivas `zernio_*` em `services/instances_pg_service.py` (`zernio_enabled`, `zernio_api_key`, `zernio_webhook_secret`, `zernio_account_id`, `zernio_page_id`, `zernio_form_ids`, `zernio_intake_authority`, `zernio_capi_transport`) e criptografia Fernet por instância para `zernio_api_key` e `zernio_webhook_secret` em `main.py`.
- **Exclusividade de CAPI por instância:** despacho exclusivo entre `disabled`, `meta_manual` e `zernio` em `_maybe_queue_meta_capi_event` (`main.py`), evitando envio duplicado de eventos de conversão.
- **Interface frontend (pt-BR):**
  - `apps/klead/dashboard/frontend/lib/api.ts`: removidos os exports/tipos de Meta OAuth e adicionado cliente tipado Zernio v2. Durante a validação de build (`next build`), o tipo compartilhado `MetaAsset` foi restaurado porque ainda é usado por `MetaAdsBusinessTree` (explorador manual de Meta Ads).
  - `apps/klead/dashboard/frontend/app/instances/[id]/page.tsx`: substituído `MetaIntegrationCard` por `ZernioIntegrationCard` em `pt-BR`, ajustado `handleSaveCredentials` e renomeada a seção manual para `"Configuração manual Meta"`.
  - `apps/klead/dashboard/frontend/app/instances/new/page.tsx`: arquivo adicional identificado na validação de build — removidos `startMetaConnect` e o seletor `metaMode`, mantendo criação direta em modo manual Meta com orientação de configurar Zernio v2 na tela da instância.

## 3. Validações executadas

| Verificação | Resultado |
|---|---|
| `pytest` completo do backend KLEAD (`.local-mp004/klead-venv`, sockets não-loopback bloqueados) | **`472 passed, 1 warning in 86.37s`** (`exit=0`) |
| Varredura de referências OAuth no código de `apps/klead` | **0 referências residuais** (apenas `META_OAUTH_` defensivo em `routers/crm.py:1004` e `test_meta_oauth_removed.py`) |
| Frontend `npm run lint` (`.local-mp004/klead/dashboard/frontend` com backup e restauração) | **`exit=0`** |
| Frontend `npm run build` (TypeScript + Turbopack Next.js 16.2.10) | **`exit=0`** |
| Integridade dos arquivos originais (`docs/fase-001/evidencias/baseline-files.json`) | **`3.505/3.505`** intactos |
| Integridade do manifesto aprovado (`docs/master-plan/_evidence/artifact-sha256.json`) | **`17/17`** intactos |

*(Nota: a visualização/auditoria consolidada de KPIs e campanhas Meta Ads permanece no módulo **Madison**. A remoção de disparos em massa no KLEAD — `MP-028`/`MP-029` — foi mantida estritamente separada desta entrega, conforme as regras 8 e 10 do [AGENTS.md](../../AGENTS.md).)*

## 4. Pendência externa e reversão

- **Pré-requisito antes da virada real em produção:** validar na conta real do Zernio v2 que as regras de encaminhamento aceitam os nomes de eventos customizados (`ContatoQuente`, `Visita`), além dos eventos padrão da Meta (`Lead`, `Contact`, `Schedule`, `Purchase`).
- **Reversão:** `git revert 672c866 583f10c` (nenhuma tabela existente foi removida; as colunas `zernio_*` são aditivas com valores default seguros `false`/`''`/`'[]'`/`'meta_manual'`).
- **Observação de nomenclatura:** a entrega implementa a integração **KLEAD + Zernio v2**, conforme esclarecido por Rica na conversa (não Zapier).
- **Próximos passos sem Docker:** `MP-028` (bloqueio seguro de disparos em massa no KLEAD), `MP-019` (contratos OIDC) ou `MP-056` (Design System); ou frentes seguintes de Zernio (`MP-032`–`MP-034`).
