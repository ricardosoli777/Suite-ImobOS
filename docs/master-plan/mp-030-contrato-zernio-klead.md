# MP-030 — Contrato Zernio v2, CAPI e plano de remoção do Meta OAuth por App no KLEAD

**Executada e verificada offline (sem Docker e sem editar código de `apps/klead/` ainda).** Incorpora a decisão **[ADR-021](../decisoes.md#adr-021--klead-remoção-do-meta-oauth-por-app-manutenção-do-modo-manual-meta-e-zernio-v2-com-capi-27122026)** de Rica.

- **Contrato canônico:** [infrastructure/contracts/klead-zernio-v2.json](../../infrastructure/contracts/klead-zernio-v2.json)
- **Suíte offline:** [test_mp030_zernio_contract.py](_evidence/test_mp030_zernio_contract.py)
- **Evidência de validação:** [mp-030-verification.json](_evidence/mp-030-verification.json)

## 1. Modos de conexão no KLEAD após a `ADR-021`

| Modo | Estado | Finalidade |
|---|---|---|
| **Manual Meta** | **Preservado** | Conexão por `meta_page_id`, `meta_ad_account_id`, `meta_capi_event_source_id` e tokens manuais + CAPI direto (`meta_capi_service.py`) |
| **Zernio v2** | **Adicionar (`MP-031`–`MP-034`)** | Entrada de formulários Meta Lead Ads (`lead.received`) + saída opcional de estágios do CRM para Meta CAPI (`POST /v2/tracking/events`) |
| **Meta OAuth por App** | **Remover (`MP-031`)** | Aplicativo particular do titular — não será disponibilizado na suíte |

*(A leitura, auditoria e análise consolidada de KPIs e campanhas Meta Ads/Google Ads permanecem no módulo **Madison** em `ads.<domínio>`.)*

## 2. Contrato técnico fixado (`https://api.zernio.com/v2`)

- **Webhook de entrada:** `POST /integrations/zernio/webhook` (sem colisão com `/webhook/{instance_id}`).
- **Assinatura:** `standard-webhooks-v1` (`webhook-id`, `webhook-timestamp`, `webhook-signature` HMAC-SHA256 `v1,<base64>`), janela máxima de `300s`, limite de `256 KiB`.
- **Respostas:** `200` somente após persistência atômica; `401` assinatura inválida/expirada; `413` payload excedente; vínculo ausente/ambíguo salvo em `pending_binding` sem escolher instância arbitrária.
- **Rotas de gestão autenticadas:** `GET/PUT/DELETE /integrations/zernio/config/{instance_id}`, `GET /integrations/zernio/status/{instance_id}`, `GET /integrations/zernio/accounts/{instance_id}` e `PUT /integrations/zernio/bindings/{instance_id}`.
- **Deduplicação e chave canônica:**
  - Entrega: `(instance_id, provider, event_id)`.
  - Submissão canônica: `(instance_id, meta_page_id, leadgen_id)` — compartilhada entre modo manual Meta e Zernio em `shadow_compare`.
- **Exclusividade de CAPI por instância:** exatamente um modo ativo (`disabled` | `meta_manual` | `zernio`), bloqueando envio duplicado.
- **Mapeamento dos 6 estágios do CRM (`POST /v2/tracking/events`):**
  - `lead` → `Lead`
  - `contato` → `Contact`
  - `contato_quente` → `ContatoQuente`
  - `agendamento` → `Schedule`
  - `visita` → `Visita`
  - `venda` → `Purchase` (`value` + `currency: "BRL"`)
- **Pendência externa antes da virada real:** confirmar no plano e nas regras de encaminhamento da conta real Zernio a aceitação dos eventos customizados (`ContatoQuente`, `Visita`) além dos padrão Meta (`Lead`, `Contact`, `Schedule`, `Purchase`).

## 3. Plano de remoção do Meta OAuth por App (10 arquivos — `MP-031`)

- **Remover (3 arquivos):** `routers/meta_oauth.py`, `services/meta_oauth_service.py`, `services/meta_oauth_pg_service.py` + variáveis `META_OAUTH_APP_ID`, `META_OAUTH_APP_SECRET` e `META_OAUTH_REDIRECT_URI`.
- **Desacoplar mantendo modo manual (5 arquivos backend):** `main.py`, `routers/instances.py`, `routers/webhook.py`, `services/meta_capi_service.py` e `services/outbound_routing.py`.
- **Atualizar interface mantendo formulário manual + aba Zernio v2 (2 arquivos frontend):** `lib/api.ts` e `app/instances/[id]/page.tsx`.
- **Banco não destrutivo:** não executar `DROP TABLE meta_connections` nem apagar dados históricos existentes.

## 4. Resultado dos testes offline e próximo passo

- **`test_mp030_zernio_contract.py`:** valida assinatura (`200`/`401`/`413`), normalização `lead.received`, deduplicação, chave canônica `shadow_compare`, `pending_binding`, rejeição de schema sem `leadgenId`, exclusividade de CAPI, normalização DDI `55` e todos os 6 estágios (`11/11` checagens + `10/10` arquivos de remoção existentes).
- **Próximo passo:** **`MP-031`** (implementar no código de `apps/klead/` a remoção do Meta OAuth por App + transporte/configuração Zernio v2 com CAPI) ou **`MP-028`** (bloqueio seguro de disparos em massa no KLEAD).
