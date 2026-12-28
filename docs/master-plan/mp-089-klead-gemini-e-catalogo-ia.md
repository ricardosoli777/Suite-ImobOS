# MP-089 — KLEAD: adaptador aditivo Gemini e catálogo dinâmico de IA

**Executada localmente sem Docker.** Adiciona suporte aditivo a **Google Gemini** (e Anthropic para paridade do contrato [ai-catalog-v1](../../infrastructure/contracts/ai-catalog-v1.json) / `MP-085`) e catálogo dinâmico paginado completo no **KLEAD**, sem novas dependências e preservando integralmente instâncias existentes, prompts, guardrails SDR, roleta, follow-up, CRM, Zernio/CAPI e **Groq histórico** (incluindo transcrição Whisper).

- **Evidência estruturada:** [mp-089-verification.json](_evidence/mp-089-verification.json)
- **Suíte dedicada (`pytest`):** [test_gemini_catalog.py](../../apps/klead/dashboard/backend/tests/test_gemini_catalog.py)
- **Contrato base (`MP-085`):** [mp-085-catalogo-dinamico-ia.md](mp-085-catalogo-dinamico-ia.md)

## 1. Catálogo dinâmico completo (`model_catalog_service.py`)

- [model_catalog_service.py](../../apps/klead/dashboard/backend/services/model_catalog_service.py):
  - Usa exclusivamente `requests` (já presente em [requirements.txt](../../apps/klead/dashboard/backend/requirements.txt)), `GET /models` apenas (**zero chamadas `POST`**), `allow_redirects=False`, timeout `15s`, limite de 2 MiB/página e `MAX_PAGES_GUARD = 50`.
  - Paginação completa para **Gemini** (`pageSize=100`, `pageToken`/`nextPageToken`), **Anthropic** (`limit=100`, `after_id`/`has_more`/`last_id`) e **OpenAI** (`after`/`has_more`/`last_id`), preservando **Groq** histórico.
  - Classifica modalidades não-LLM (`embeddings`, `image`, `video`, `audio`, `unknown`), marca `structuredJson` e `costTier` como `"unknown"` quando não confirmados e ordena deterministicamente sem inferir data pelo nome.
  - Cache thread-safe isolado por `(scope_id, provider, sha256(api_key))` com remoção imediata em `401`/`403`.
  - Estados explícitos: `missing_key`, `invalid_or_revoked_key`, `rate_limited_or_quota_exceeded`, `empty_catalog`, `pagination_loop_detected`, `pagination_interrupted_partial`, sem fallback pago automático.

## 2. Adaptador aditivo Gemini sem alterar regras SDR

- [responder_service.py](../../apps/klead/dashboard/backend/services/responder_service.py): adiciona `_qualify_gemini()`, `_qualify_anthropic()` e `_dispatch_qualify()` com chave apenas no header (`x-goog-api-key` / `x-api-key`), sem fallback cruzado para `openai_key` quando `llm_provider` for `gemini` ou `anthropic`. Mantém intactos `_SYSTEM_WRAPPER`, `_apply_output_guardrails`, `_leaks_confidential`, `detect_injection_attempt`, teto de score `30`, `_HANDOFF_FALLBACK`, retry e caminho OpenAI/Groq.
- [openai_service.py](../../apps/klead/dashboard/backend/services/openai_service.py): branch aditivo para `gemini` e `anthropic` em `generate_message()` preservando integralmente `_create_chat_completion` e o caminho OpenAI/Groq.
- [instances_pg_service.py](../../apps/klead/dashboard/backend/services/instances_pg_service.py): coluna aditiva `key_gemini text NOT NULL DEFAULT ''` (`CREATE TABLE` + `ALTER TABLE ... IF NOT EXISTS`).
- [main.py](../../apps/klead/dashboard/backend/main.py), [routers/instances.py](../../apps/klead/dashboard/backend/routers/instances.py), [routers/conversations.py](../../apps/klead/dashboard/backend/routers/conversations.py), [.env.example](../../apps/klead/.env.example) e [docker-stack.yml](../../apps/klead/docker-stack.yml):
  - `key_gemini` incluída em `_SENSITIVE_FIELDS` (Fernet) e mascarada nas respostas.
  - `_default_ai_config()` usa `gemini` / `gemini-3.8-flash` **apenas em novas instalações sem config salva**; instâncias antigas preservam `groq`/`openai`/prompts/chaves.
  - Novo endpoint `POST /settings/ai/models` com `Cache-Control: no-store`, autenticação e validação de acesso por instância, sem expor chaves.

## 3. Frontend (`Configurações > IA Global`)

- [api.ts](../../apps/klead/dashboard/frontend/lib/api.ts) e [page.tsx](../../apps/klead/dashboard/frontend/app/settings/ai/page.tsx): adicionados **Google Gemini (principal)**, **Anthropic** e **Groq (histórico)** ao lado de **OpenAI**, preservação da escolha salva ao carregar `getAiGlobalConfig()`, botão **"Atualizar catálogo de modelos"** sem teto nominal, `<details>` para modelos não-LLM incompatíveis e alertas claros em `pt-BR`.

## 4. Verificação executada

| Checagem | Resultado |
|---|---|
| Backend `pytest` completo (`tests/`) | **`482/482` aprovados** (`472` existentes + `10/10` novos em `test_gemini_catalog.py`) |
| Frontend `npm run lint` (`eslint`) | **`exit=0`** |
| Frontend `npm run build` (`next build`) | **`exit=0`, `31/31` páginas** |
| Regressão `MP-085` (`test_ai_catalog_v1.py`) | **`12/12` aprovados** |
| Originais / manifesto congelado / `tokens.json` | **`3.505/3.505` / `17/17` / intacto** |

> Limite honesto offline: chamadas reais à API do Google Gemini e execução com Docker/Postgres serão homologadas na VPS definitiva (`MP-072`). A remoção de disparos em massa (`MP-028`/`MP-029`) segue em tarefa separada.

## 5. Reversão

Reverter o commit da `MP-089` remove o adaptador/endpoint sem apagar segredos, instâncias, conversas ou regras SDR. A coluna aditiva `key_gemini` permanece inócua caso já aplicada no Postgres.
