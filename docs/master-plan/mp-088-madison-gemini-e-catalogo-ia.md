# MP-088 — Madison: Gemini principal em novas configurações e catálogo dinâmico de IA

**Executada localmente sem Docker.** Define **Gemini** como provedor padrão apenas em **novas configurações self-hosted** (preservando escolhas já salvas, o modo hospedado cloud e os três ambientes `gemini`, `claude` e `codex`), implementa o catálogo dinâmico completo conforme [ai-catalog-v1](../../infrastructure/contracts/ai-catalog-v1.json) (`MP-085` / `ADR-020`) sem teto nominal e mantém aprovação humana, `brain`, agendador e SDK/CLIs fixados.

- **Evidência estruturada:** [mp-088-verification.json](_evidence/mp-088-verification.json)
- **Contrato de catálogo:** [dynamic-models.test.mjs](../../apps/madison/tests/contracts/dynamic-models/dynamic-models.test.mjs)
- **Contrato base (`MP-085`):** [mp-085-catalogo-dinamico-ia.md](mp-085-catalogo-dinamico-ia.md)

## 1. Gemini padrão em novas configurações preservando os 3 ambientes

- [providers.ts](../../apps/madison/packages/core/madison/providers/providers.ts): reordena `MODEL_PROVIDERS = ['gemini', 'claude', 'codex']`, define `DEFAULT_PROVIDER = 'gemini'`, mantém `LEGACY_DEFAULT_PROVIDER = 'claude'` para ambientes sem MCP proxy, atualiza `SUGGESTED_MODELS` apenas como dicas não bloqueantes e exporta os tipos browser-safe do contrato `ai-catalog-v1`.
- [cloud-keys.ts](../../apps/madison/packages/core/madison/setup/cloud-keys.ts): preserva `'claude'` como padrão quando `stored === false` no modo hospedado cloud (`MADISON_MODE=cloud`), sem alterar o isolamento multi-workspace existente.
- [model-choice.ts](../../apps/madison/apps/server/src/model-choice.ts) e [config.ts](../../apps/madison/apps/server/src/config.ts): `NEW_INSTALL_DEFAULT_PROVIDER = 'gemini'` aplica-se somente quando não há `MADISON_PROVIDER`, não há escolha salva e o MCP proxy suporta os 3 runtimes (`RUNTIME_PROVIDERS`). Sem proxy, mantém `'claude'`.
- [gemini-config.ts](../../apps/madison/apps/server/src/runtime/gemini-config.ts): preserva `GEMINI_CLI_VERSION = '0.74.1'`, `tools.core` restrito aos servidores MCP e `skills.enabled: false`, adicionando validação explícita por `GEMINI_MODEL_ID_PATTERN` antes de gravar `settings.json`.
- [.env.schema](../../apps/madison/packages/config/.env.schema) e [.env.example](../../apps/madison/.env.example): atualizados apenas comentários (sem novas variáveis), regenerando `.env.example` via `makeExample()`.

## 2. Catálogo dinâmico completo de IA (`ai-catalog-v1`)

- [catalog.ts](../../apps/madison/packages/core/madison/providers/catalog.ts):
  - Paginação completa (`GET` apenas, zero chamadas `POST`, `redirect: 'manual'`, limite de 2 MiB/página, `MAX_PAGES_GUARD = 50`) para **Gemini** (`pageSize=100`, `pageToken`/`nextPageToken`), **Claude/Anthropic** (`limit=100`, `after_id`/`has_more`/`last_id`) e **OpenAI/Codex** (`after`/`has_more`/`last_id`).
  - Classificação explícita de modelos não-LLM (`embeddings`, `image`, `video`, `audio`, `unknown`), `costTier: 'unknown'` e **`cliCompatible: 'unknown'`** (listar via API não comprova suporte na versão fixada do CLI).
  - Ordenação determinística (`createdAt` desc quando fornecido, senão `id` asc) sem inferir data pelo nome do modelo.
  - Cache isolado por `(scopeId, provider, sha256(key))` com invalidação em `401`/`403`; estados explícitos `missing_key`, `invalid_or_revoked_key`, `rate_limited_or_quota_exceeded`, `empty_catalog`, `pagination_loop_detected` e `pagination_interrupted_partial`, sem fallback pago automático.
- [route.ts](../../apps/madison/apps/web/app/api/setup/model/catalog/route.ts), [model-api.ts](../../apps/madison/apps/web/app/%28app%29/model-provider/model-api.ts) e [ModelProviderPanel.tsx](../../apps/madison/apps/web/app/%28app%29/model-provider/ModelProviderPanel.tsx):
  - Endpoint `GET /api/setup/model/catalog?provider=...&refresh=1` protegido por `requireSetupApi()` com `NO_STORE` e credenciais mantidas apenas no servidor.
  - Botão `"Refresh models"` populando `<datalist id="model-suggestions">` sem teto fixo, mantendo modelos salvos com aviso explícito caso desapareçam da lista da conta (sem troca silenciosa de provedor) e exibindo `<details>` para modelos não-LLM incompatíveis.

## 3. SDK/CLIs fixados preservados

| Componente | Versão fixada |
|---|---|
| `infra/docker/gemini-cli.json` (`GEMINI_CLI_VERSION`) | `0.74.1` |
| `infra/docker/codex.json` | `0.179.0` |
| `infra/docker/claude-code.json` | `2.1.346` |
| `@anthropic-ai/claude-agent-sdk` | `^0.3.296` |

## 4. Verificação executada

| Checagem | Resultado |
|---|---|
| `packages/config/test/schema.test.ts` | **`10/10` aprovados** (`exit=0`) |
| `packages/core` Vitest (`provider-key`, `provider-catalog`) | **`49/49` aprovados** (`exit=0`) |
| `apps/web` Vitest (`model.test.ts`, `ModelProviderPanel.test.tsx`) | **`13/13` + `39/39` aprovados** (`exit=0`) |
| `apps/server` `tsc --noEmit` | **`exit=0`** |
| `apps/server/test/runtime-gemini.test.ts` | **`45/45` aprovados** (`exit=0`) |
| `apps/server/test/model-choice.test.ts` | `21/23` aprovados (novo teste `MP-088` OK; 2 falhas POSIX/Windows pré-existentes da `MP-004` em `loginFileStamp` e `codexHome`) |
| Contrato `dynamic-models.test.mjs` | **`6/6` aprovados** (`exit=0`) |
| Regressão `MP-085` (`test_ai_catalog_v1.py`) | **`12/12` aprovados** (`exit=0`) |
| Originais / manifesto congelado / `tokens.json` | **`3.505/3.505` / `17/17` / intacto** |

> Limites honestos de ambiente Windows offline: além das 2 falhas POSIX/Windows já registradas na `MP-004` (`model-choice.test.ts`), a execução conjunta de `mcp-proxy` + `agent-actions` + `runtime-switch` avançou `46/47` casos iniciais (1 falha POSIX de `shell user`) antes de travar em handle no Windows e ser interrompida. A execução real do container Linux com Gemini CLI `0.74.1` / Codex / Claude Code e `AGENT_MCP_PROXY=on` será homologada na VPS definitiva (`MP-072`).

## 5. Reversão

Reverter o commit da `MP-088` restaura os arquivos alterados sem migrações de banco e preservando escolhas já salvas, chaves seladas, chats anteriores e `brain`.
