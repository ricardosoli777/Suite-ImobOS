# Contrato `ai-catalog-v1` — Catálogo dinâmico completo de IA (`MP-085`)

**Status:** contrato fixado e validado offline (`ADR-020`), sem alterar ainda o código de IA dos aplicativos (`MP-087`–`MP-090`).

- **Contrato estruturado:** [ai-catalog-v1.json](../../infrastructure/contracts/ai-catalog-v1.json)
- **Suíte offline de contrato:** [test_ai_catalog_v1.py](../../tests/contracts/ai-catalog/test_ai_catalog_v1.py)
- **Evidência estruturada:** [mp-085-verification.json](../master-plan/_evidence/mp-085-verification.json)

## 1. Provedores e paginação completa (sem teto de 5 modelos)

| Provedor | Papel | Endpoint `GET` | Header de autenticação | Paginação |
|---|---|---|---|---|
| **Gemini (AI Studio)** | **Principal** | `https://generativelanguage.googleapis.com/v1beta/models` | `x-goog-api-key` | `pageSize` + `pageToken` até `nextPageToken` ausente |
| **OpenAI** | Opcional | `https://api.openai.com/v1/models` | `Authorization: Bearer <chave>` | `has_more` + `after` (quando presentes) |
| **Anthropic** | Opcional | `https://api.anthropic.com/v1/models` | `x-api-key` + `anthropic-version: 2023-06-01` | `limit` + `after_id` enquanto `has_more === true` |

## 2. Regras de normalização, custo e segurança

- **Sem lista fixa bloqueante:** exibir todos os modelos retornados pela chave, preservando IDs e aliases distintos.
- **Ordenação determinística:** por `createdAt` decrescente quando fornecido pela API; caso contrário, por `id` ascendente (**proibido inventar data pela grafia do nome**).
- **Capacidades e custo transparentes:** classificar em `llm | embeddings | audio | image | video | unknown`. Recursos desconhecidos (tools, JSON estruturado, elegibilidade à cota gratuita) aparecem explicitamente como **`unknown`**.
- **Sem geração paga no cadastro:** cadastrar/validar chave executa apenas `GET /models` (`0` chamadas `POST` de geração).
- **Sem fallback pago automático:** `401/403` (`invalid_or_revoked_key`) e `429` (`rate_limited_or_quota_exceeded`) interrompem com estado explícito sem trocar de provedor ou modelo pago.
- **Preservação de escolha:** modelo novo não sobrescreve escolha salva; modelo retirado gera `model_retired_or_unavailable` mantendo a configuração original visível.
- **Proteção contra falhas de paginação:** cursor repetido gera `pagination_loop_detected`; interrupção no meio gera `pagination_interrupted_partial` sem mascarar o erro.
- **Isolamento de cache e segredos:** chave armazenada criptografada apenas no módulo responsável (nunca distribuída pelo Core global nem exposta em logs). Cache chaveado por `(scopeId, provider, sha256(apiKey))` com invalidação imediata ao rotacionar/revogar.

## 3. Mapeamento nos módulos (`MP-087`–`MP-090`)

- **DMFlow (`MP-087`):** [flow-ai-provider.ts](../../apps/dmflow/backend/src/lib/flow-ai-provider.ts) — remover interseção com `AI_MODELS` estático e paginar completamente.
- **Madison (`MP-088`):** [providers.ts](../../apps/madison/packages/core/madison/providers/providers.ts) — manter os 3 ambientes (`claude`, `codex`, `gemini`) e priorizar Gemini em novas configurações com catálogo dinâmico.
- **KLEAD (`MP-089`):** [main.py](../../apps/klead/dashboard/backend/main.py) — adicionar Gemini de forma aditiva preservando prompts, SDR, qualificação, roleta e Groq histórico.
- **Studio (`MP-090`):** manter renderização, voz e transcrição locais intocadas; preferir Gemini apenas no assistente compatível.
- **Core / Oferta Ativa:** login, navegação, métricas e telefonia não dependem de LLM.
