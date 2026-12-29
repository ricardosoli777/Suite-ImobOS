# MP-090 — Studio: preferência Gemini e catálogo dinâmico de IA

**Executada localmente sem Docker.** Define **Google Gemini** como assistente preferencial apenas em novas configurações do **Studio** (`apps/studio`) e integra o catálogo dinâmico completo de modelos ([ai-catalog-v1](../../infrastructure/contracts/ai-catalog-v1.json) / `MP-085`) sem novas dependências, preservando os **4 adaptadores CLI** (`gemini`, `claude`, `codex`, `antigravity`), escolhas salvas anteriores, isolamento de credenciais e todos os motores locais de vídeo, áudio, imagem e transcrição.

- **Evidência estruturada:** [mp-090-verification.json](_evidence/mp-090-verification.json)
- **Suíte offline (`node:test`):** [modelos-ia.test.mjs](../../apps/studio/interface/testes/modelos-ia.test.mjs)
- **Contrato base (`MP-085`):** [mp-085-catalogo-dinamico-ia.md](mp-085-catalogo-dinamico-ia.md)

## 1. Catálogo dinâmico completo (`modelos-ia.mjs`)

- [modelos-ia.mjs](../../apps/studio/interface/modelos-ia.mjs):
  - Implementado exclusivamente com recursos nativos do Node.js (`node:crypto`, `fetch`), **zero novas dependências** em [package.json](../../apps/studio/package.json).
  - Paginação completa `GET /models` (zero chamadas `POST`, `redirect: 'error'`, timeout `15s`, `MAX_PAGES_GUARD = 50`) para **Gemini** (`pageSize=100`, `pageToken`/`nextPageToken`), **OpenAI** (`has_more`/`after`) e **Anthropic** (`limit=100`, `has_more`/`after_id`).
  - Chaves enviadas **apenas por header HTTP** (`x-goog-api-key`, `Authorization: Bearer`, `x-api-key` + `anthropic-version`), nunca em query string, logs ou respostas.
  - Classifica modalidades (`llm`, `embeddings`, `audio`, `image`, `video`, `unknown`), ordena deterministicamente (`createdAt` decrescente quando informado pela API; senão `id` ascendente — sem inferir data pelo nome) e marca explicitamente `cliCompatible: 'unknown'`, `tools: 'unknown'`, `structuredOutput: 'unknown'` e `costTier: 'unknown'` (**lista da API ≠ compatibilidade garantida no CLI**).
  - Cache em memória isolado por `(scopeId, provider, sha256(apiKey))` com invalidação imediata ao rotacionar/apagar chave ou receber HTTP `401`/`403`.
  - Estados explícitos sem fallback pago automático: `ok`, `empty_catalog`, `missing_key`, `invalid_or_revoked_key`, `rate_limited_or_quota_exceeded`, `pagination_loop_detected`, `pagination_interrupted_partial`, `network_error`, `provider_unreachable`.

## 2. Preferência Gemini em novas instalações e isolamento (`ias.mjs`)

- [ias.mjs](../../apps/studio/interface/ias.mjs):
  - `DEFAULT_NEW_IA = 'gemini'` e `gemini` posicionado em primeiro lugar em `ADAPTADORES` / `IAS`, **preservando integralmente os 4 CLIs** (`gemini`, `claude`, `codex`, `antigravity`) e qualquer escolha já salva em `projetos/claude-escolha.json`.
  - `usarChaveGemini()` invalida imediatamente o cache de catálogo dinâmico ao rotacionar ou remover a chave.
  - `ambiente(ia, modo)` mantém isolamento estrito: somente `ia === 'gemini'` recebe `GEMINI_API_KEY`; `modo === 'imagem'` continua removendo `OPENAI_API_KEY`, `GEMINI_API_KEY` e `GOOGLE_API_KEY`.
  - `modelosDe('gemini')` mescla as opções estáticas do CLI com todos os modelos LLM retornados pela API (sem teto de 5) e preserva o `modelo` salvo mesmo quando ausente/retirado do catálogo atual (`savedModelUnavailable: true`).
  - `infoIA()` retorna resumo `catalogo` sem segredos.

## 3. Rotas e interface (`contas-ia.mjs`, `servidor.mjs`, `programa.js`, `index.html`)

- [contas-ia.mjs](../../apps/studio/interface/contas-ia.mjs): nova rota autenticada `POST /api/ias/modelos` com `Cache-Control: no-store`, retornando HTTP `200` (`ok`/`empty_catalog`), `400` (`missing_key`/`unsupported_provider`) ou `502` em erro do provedor (nunca `401` para não derrubar sessão local). Nunca ecoa a chave.
- [servidor.mjs](../../apps/studio/interface/servidor.mjs): helper `json()` aceita headers extras; `GET /api/claude` e `POST /api/claude/escolha` enviam `Cache-Control: no-store`.
- [programa.js](../../apps/studio/interface/publico/programa.js): botão **"Atualizar modelos"** no cartão do Gemini quando há chave salva, exibindo contagem e aviso de compatibilidade CLI.
- [index.html](../../apps/studio/interface/publico/index.html): preserva `MODELO` salvo/dinâmico mesmo se ausente na lista atual (`(salvo — verificar catálogo)`), sem reset silencioso.

## 4. Verificação executada

| Checagem | Resultado |
|---|---|
| `node --check` (`modelos-ia`, `ias`, `contas-ia`, `servidor`) | **`exit=0`** |
| Suíte offline `node --test interface/testes/modelos-ia.test.mjs` | **`8/8` aprovados** |
| Regressão `MP-085` (`test_ai_catalog_v1.py`) | **`12/12` aprovados** |
| Regressão `apps/core` (`npm test`) | **`4/4` aprovados** |
| Originais / manifesto congelado / `tokens.json` | **`3.505/3.505` / `17/17` / intacto** |

> Limite honesto offline: os testes de integração existentes em `interface/testes/` que dependem de `ffmpeg-static` não rodam neste workspace sem `npm install` local (proibido pela política sem Docker/deps); os motores locais em `motor/` e `package.json` permaneceram intocados. A homologação real com chave Google Gemini, Linux/headless e Docker Swarm ocorrerá na VPS (`MP-045` / `MP-046` / `MP-072`).

## 5. Reversão

Reverter o commit da `MP-090` restaura o comportamento anterior sem tocar em `projetos/`, credenciais ou motores locais de mídia/áudio/transcrição.
