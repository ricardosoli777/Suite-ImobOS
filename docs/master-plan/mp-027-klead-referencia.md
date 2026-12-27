# MP-027 — Referência comportamental preservada do KLEAD

**Executada e verificada localmente (sem Docker e sem alterar código do aplicativo).** Todos os 36 arquivos `test_*.py` (`499/499` testes) de `apps/klead/dashboard/backend/tests/` foram executados com rede externa bloqueada, cache/logs/XML em `.local-mp004/mp027-cache/` e árvore `apps/` mantida limpa.

- **Script executor:** [capture_mp027_klead_baseline.py](_evidence/capture_mp027_klead_baseline.py)
- **Evidência estruturada:** [mp-027-klead-baseline.json](_evidence/mp-027-klead-baseline.json)
- **Commit base do KLEAD em `main`:** `5b66c06c5052`

## 1. Cobertura por domínio (36 arquivos / 499 testes)

| Grupo | Status nas `MP-028/029` e `MP-030–035` | Arquivos | Testes aprovados |
|---|---|---:|---:|
| `sdr_respostas_ia` (`test_responder_service.py`, `test_prompt_injection_guardrails.py`) | **Preservado** | 2 | **44/44** |
| `followup_agendamento` (`test_scheduler.py`, `test_confirmation_service.py`) | **Preservado** | 2 | **18/18** |
| `roleta_atribuicao` (`test_assignment_roleta.py`) | **Preservado** | 1 | **13/13** |
| `envio_individual_evolution` (`test_outbound_routing.py`, `test_evolution_service_qr.py`, `test_reconnect_cache.py`) | **Preservado** | 3 | **15/15** |
| `inbox_webhooks_polls` (`test_webhook_inbound_flow.py`, `test_inbox_polls.py`, `test_webhook_secret_rotation.py`, `test_identity_resolver.py`, `test_identity_alias_pg_service.py`) | **Preservado** | 5 | **60/60** |
| `crm_funil_historico` (`test_crm_history_archive.py`, `test_crm_source_meta.py`, `test_crm_waitlist_persistence.py`, `test_pg_services.py`, `test_perf_hot_paths.py`) | **Preservado** | 5 | **66/66** |
| `meta_direto_oauth_capi` (`test_meta_webhooks.py`, `test_meta_oauth_instance_scope.py`, `test_meta_oauth_refresh.py`, `test_meta_capi_transport_independence.py`, `test_meta_graph_v27.py`, `test_meta_ads_explorer.py`, `test_meta_bsuid.py`, `test_meta_status.py`) | **Preservado** | 8 | **112/112** |
| `auth_seguranca_billing` (`test_2fa.py`, `test_audit_trail.py`, `test_billing_webhook.py`, `test_email_verification.py`, `test_instance_ownership_integrity.py`, `test_security_fixes.py`) | **Preservado** | 6 | **144/144** |
| `disparos_e_gating_referencia_pre_mp028` (`test_campaign_disparador.py`, `test_plan_gating.py`, `test_plans_features.py`, `test_lite_endpoint_gating.py`) | **Referência pré-MP-028** | 4 | **27/27** |
| **Total** | **8 preservados + 1 referência** | **36** | **499/499** |

## 2. Comportamentos obrigatórios preservados (não regredir)

1. **SDR / IA e guardrails:** qualificação, prompts, proteção contra injeção de prompt e respostas automáticas permanecem idênticos.
2. **Follow-up individual e agendamento:** `scheduler.py` e confirmação preservam sua lógica e cadência.
3. **Roleta e atribuição de atendentes:** filas de atribuição (`/assignments/*`) não são filas de disparo em massa e permanecem intactas.
4. **Envio individual e Evolution Go:** `/send-direct`, `/send`, `/send-audio`, `/send-media`, QR e cache de reconexão permanecem intactos.
5. **Inbox, polls e resolução de identidade:** fluxo inbound de webhook, enquetes, rotação de segredo de webhook e aliases de identidade permanecem intactos.
6. **CRM, funil e histórico:** arquivamento, origem Meta, waitlist, serviços PG e histórico de campanhas anteriores permanecem intactos.
7. **Meta direto, OAuth, CAPI e métricas:** webhooks diretos, OAuth com escopo de instância, refresh de token, CAPI independente de transporte, Graph API e explorador de anúncios permanecem intactos até eventual troca homologada por vínculo. *(Na suíte imobOS, a visualização/auditoria consolidada de anúncios e KPIs fica no módulo **Madison**.)*
8. **Autenticação, 2FA, auditoria, propriedade e billing:** regras atuais permanecem intactas.

## 3. Hashes SHA-256 de referência (pré-MP-028/029/030)

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| `apps/klead/dashboard/backend/services/campaign_service.py` | 22.988 | `c9bb42d6f3ea435fc2c45cd8aed584d1633d45f19e9728f6c7d1181605b8186b` |
| `apps/klead/dashboard/backend/routers/instances.py` | 90.730 | `33267571e2269e95938b6181fe8f2d2ab53bfa6348f2ae46d92f7435fac42874` |
| `apps/klead/dashboard/backend/services/plans.py` | 4.017 | `f787b20986544de41708ead4aa39efdd6afdd6a70a560f571eea3a1dadef932e` |
| `apps/klead/dashboard/backend/main.py` | 154.511 | `bd2fe1ebea708912b5052fafaa3a5cb3ad54d615f5f98f7a75c96eb5faad48ef` |
| `apps/klead/dashboard/backend/core/state.py` | 355 | `a04c2bac60777ea73dad96085487bad0670448bae50c559d6185d6cd94ef5404` |
| `apps/klead/dashboard/backend/routers/meta_oauth.py` | 27.229 | `a317bbc0a7fe4f28c96d6421d642adf116bc668e0ebeee19b24b2c281e0dccca` |
| `apps/klead/dashboard/backend/routers/webhook.py` | 68.615 | `2a637a864e722ec2dd408afcc869487bca9568332b4f0aa2d7b0badeddb138cb` |
| `apps/klead/dashboard/backend/services/responder_service.py` | 20.903 | `bbf3174022e6b9af4994e3b742d60dbb2e655a57af54f613b334374f2aeb7c7` |
| `apps/klead/dashboard/backend/services/scheduler.py` | 2.853 | `868e2073c00ca1b1291b10185ce291be539ea7f1aaa3776e117cbae70a4f250a` |
| `apps/klead/dashboard/backend/services/assignment_service.py` | 27.348 | `64a3334d7db5fd2932e189a8b845711f1a44b3ee06e134306ddf60945e8b26d6` |
| `apps/klead/dashboard/backend/services/outbound_routing.py` | 5.615 | `34f58bc588f57ebd7bc2f0a342cdb9aa9736f5dca1965b732755ef8457d14a55` |
| `apps/klead/dashboard/frontend/app/instances/[id]/page.tsx` | 207.153 | `1ffd58f3dbc13601c74c8c83be4ba02086269f39e487ab8b85fa7c90b8d2c473` |
| `apps/klead/dashboard/frontend/lib/api.ts` | 72.898 | `7919ae90d0e79c3a54aed30f78a8e8d3015cabf120b6b02af27a40f36d7be3c0` |

## 4. Reversão e desbloqueios

- **Reversão:** puramente documental (`git revert` do commit da `MP-027`); zero edição em `apps/klead/` ou nas pastas originais.
- **Tarefas desbloqueadas sem Docker:** **`MP-028`** (bloquear novos disparos em massa com segurança) e **`MP-030`** (fixar contrato Zernio v2, escopos e vínculos de formulários no KLEAD).
