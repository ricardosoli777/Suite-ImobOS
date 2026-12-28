# MP-087 — DMFlow: retirada do Resend, Gmail SMTP e catálogo dinâmico de IA

**Executada localmente sem Docker.** Remove o transporte `Resend` do alvo ativo do DMFlow, consolida **Gmail SMTP com senha de aplicativo** como único transporte transacional de e-mail e aplica integralmente o contrato [ai-catalog-v1](../../infrastructure/contracts/ai-catalog-v1.json) (`MP-085` / `ADR-020`) sem teto nominal de modelos e preservando cadastro, `AuthSession`/`jti`, isolamento por workspace e fluxos existentes.

- **Evidência estruturada:** [mp-087-verification.json](_evidence/mp-087-verification.json)
- **Contrato de catálogo:** [provider-catalog.test.mjs](../../apps/dmflow/tests/contracts/provider-catalog/provider-catalog.test.mjs)
- **Contrato base (`MP-085`):** [mp-085-catalogo-dinamico-ia.md](mp-085-catalogo-dinamico-ia.md)

## 1. Remoção do Resend e consolidação do Gmail SMTP

- [env.ts](../../apps/dmflow/backend/src/env.ts): removida a variável `RESEND_API_KEY` do schema Zod. Variáveis legadas em `.env` existentes são ignoradas sem impedir o boot, mas nunca entram em `env`.
- [email.ts](../../apps/dmflow/backend/src/lib/email.ts): removida a chamada `fetch("https://api.resend.com/emails", ...)`. O transporte único agora é `smtp.gmail.com` (`GMAIL_SMTP_PORT` `465`/TLS ou `587`/STARTTLS) com remoção de espaços da senha de aplicativo. Configurações ausentes ou inválidas falham explicitamente sem imprimir links ou senhas em logs.
- [.env.example](../../apps/dmflow/.env.example) e [docker-stack.yml](../../apps/dmflow/infra/docker-stack.yml): removida a seção/variável `RESEND_API_KEY` e exposta `GMAIL_SMTP_PORT: ${GMAIL_SMTP_PORT:-587}`.
- [auth.ts](../../apps/dmflow/backend/src/routes/auth.ts): **não alterado** — mantém `prisma.user.upsert` antes do envio, invalidação do token e erro `503` com `"Cadastro preservado..."` em falha SMTP, `AuthSession`/`jti` com expiração de 24h e `Cache-Control: no-store`.

## 2. Catálogo dinâmico completo de IA (`ai-catalog-v1`)

- [@dmflow/flow-core/src/ai-models.ts](../../apps/dmflow/packages/flow-core/src/ai-models.ts): exporta `AI_PROVIDERS = ["gemini", "openai", "anthropic"]`, `DEFAULT_AI_PROVIDER = "gemini"`, `MODEL_ID_PATTERN`, `isValidModelId()` e os tipos `AICatalogModel`, `AICatalogResult`, `AICatalogStatus`, `AIModelModality`, `AICapabilityState` e `AICostTier`. `AI_MODELS` permanece apenas como referência/dica não bloqueante.
- [flow-ai-provider.ts](../../apps/dmflow/backend/src/lib/flow-ai-provider.ts):
  - Implementa `fetchProviderCatalog()` com paginação completa (`GET` apenas, `maxPagesGuard = 50`, sem teto de 4 ou 5 modelos): Gemini (`pageSize=100` + `pageToken`/`nextPageToken`), Anthropic (`limit=100` + `after_id`/`has_more`/`last_id`) e OpenAI (`after`/`has_more`/`last_id`).
  - Detecta loop de paginação (`pagination_loop_detected`) e interrupção parcial na página 2+ (`pagination_interrupted_partial`).
  - Classifica modalidades não-LLM (`embeddings`, `image`, `video`, `audio`, `unknown`) com motivo explícito em `pt-BR`; marca `structuredJson` e `costTier` como `"unknown"` quando não confirmados.
  - Ordenação determinística (`createdAt` desc quando fornecido pela API, senão `id` asc), sem inferir data pelo nome do modelo.
  - Cache isolado por `(scopeId, provider, sha256(key))` com TTL de 5 min e invalidação imediata em `401`/`403`.
  - Erros `401`/`403` e `429` do provedor retornam HTTP `502` (nunca `401`, evitando logout automático da sessão do DMFlow em [api.ts](../../apps/dmflow/frontend/lib/api.ts)) com `code: "invalid_or_revoked_key"` / `"rate_limited_or_quota_exceeded"` e sem fallback silencioso.
  - `generateWithProvider()` valida sintaxe por `isValidModelId()` em vez de bloquear modelos inéditos fora de `AI_MODELS`.
- [flow-generation.ts](../../apps/dmflow/backend/src/lib/flow-generation.ts) e [routes/flow-generation.ts](../../apps/dmflow/backend/src/routes/flow-generation.ts): removida a barreira estática `AI_MODELS`; `GET /flow-ai/catalog` expõe `primaryProvider: "gemini"`, `dynamic: true` e `maxModelsCap: null`; `POST /flow-ai/models` retorna o `AICatalogResult` completo com escopo `${req.workspaceId}:${req.userId}`.
- [ai-flow-creator.tsx](../../apps/dmflow/frontend/components/flow-editor/ai-flow-creator.tsx): define **Google Gemini** como provedor padrão em novas seleções (OpenAI e Anthropic opcionais), preserva a escolha salva mesmo quando o modelo é novo ou descontinuado, agrupa modelos compatíveis e incompatíveis sem teto fixo e orienta explicitamente em `pt-BR` sem troca silenciosa de provedor.

## 3. Verificação executada

| Checagem | Resultado |
|---|---|
| Build `@dmflow/flow-core` (`tsc`) | `exit=0` |
| Backend `tsc --noEmit` | `exit=0` |
| Backend `vitest run src` | **`26/26` arquivos, `190/190` testes aprovados** |
| Frontend `tsc --noEmit` | `exit=0` |
| Contrato `provider-catalog.test.mjs` | **`6/6` testes aprovados** |
| Regressão `MP-085` (`test_ai_catalog_v1.py`) | **`12/12` checagens aprovadas** |
| Originais / manifesto congelado / `tokens.json` | **`3.505/3.505` / `17/17` / intacto** |

> Nota sobre limite de ambiente offline: o acoplamento real ao SSO/OIDC do Keycloak (`MP-020`/`MP-022`/`MP-086`) e o envio SMTP real contra `smtp.gmail.com` ficam pendentes para a subida com Docker na VPS definitiva (`MP-072`). Arquivos legados (`apps/dmflow/Manual de Instalação/` e `apps/dmflow/installer/install.py`) não foram tocados.

## 4. Reversão

Reverter o commit da `MP-087` restaura integralmente os arquivos alterados sem impacto em banco, tokens salvos ou sessões existentes. Não há migrações de banco nesta tarefa.
