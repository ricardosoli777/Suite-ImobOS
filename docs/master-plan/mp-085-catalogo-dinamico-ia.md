# MP-085 — Catálogo dinâmico completo de IA e contrato de credenciais/modelos

**Executada offline (sem Docker e sem alterar código de IA dos aplicativos existentes).** Consolida a decisão **`ADR-020`** definindo o contrato canônico de descoberta dinâmica de modelos para os 3 provedores (**Gemini principal via AI Studio**, **OpenAI** e **Anthropic** opcionais), sem teto de 5 modelos e sem fallback pago automático.

- **Contrato canônico JSON:** [ai-catalog-v1.json](../../infrastructure/contracts/ai-catalog-v1.json)
- **Especificação do contrato:** [docs/contracts/ai-catalog-v1.md](../contracts/ai-catalog-v1.md)
- **Suíte offline de testes:** [test_ai_catalog_v1.py](../../tests/contracts/ai-catalog/test_ai_catalog_v1.py)
- **Evidência estruturada:** [mp-085-verification.json](_evidence/mp-085-verification.json)

## 1. Principais garantias do contrato

- **Gemini principal, 3 provedores, paginação completa:** `GET /models` seguindo `nextPageToken` / `has_more` até o fim, sem teto artificial de 5 modelos e sem lista fixa bloqueante.
- **Zero geração paga ao cadastrar chave:** validação usa apenas `GET /models` (`0` chamadas `POST` de geração).
- **Transparência de capacidades e custo:** modalidades `llm | embeddings | audio | image | video | unknown`; recursos e elegibilidade à cota gratuita marcados como `unknown` quando não confirmados.
- **Sem fallback pago automático:** `401/403` (`invalid_or_revoked_key`) e `429` (`rate_limited_or_quota_exceeded`) expõem estado explícito sem trocar de provedor ou ativar faturamento.
- **Cache isolado e sem vazamento:** chaveado por `(scopeId, provider, sha256(apiKey))`, invalidação imediata ao rotacionar/revogar, e preservação da escolha salva quando um modelo é retirado (`model_retired_or_unavailable`).

## 2. Resultado dos testes offline e integridade

- `test_ai_catalog_v1.py`: **`12/12` cenários aprovados** (incluindo paginação com 12 modelos Gemini / 8 Anthropic, loop de paginação, página interrompida, `0` chamadas de geração, `401`/`403`/`429`, modelo retirado, catálogo vazio, ordenação determinística e fontes auditadas presentes).
- Integridade: **`3.505/3.505` originais** e **`17/17` artefatos aprovados** intactos.

## 3. Reversão e próximos passos

- **Reversão:** reverter apenas este commit de contrato/testes; nenhum código de produção em `apps/` foi alterado.
- **Próximos passos (`MP-087`–`MP-090`):** aplicar o contrato em DMFlow (`flow-ai-provider.ts`), Madison (`providers.ts`), KLEAD (`main.py`, aditivo preservando Groq histórico e SDR) e Studio (mantendo motores locais).
