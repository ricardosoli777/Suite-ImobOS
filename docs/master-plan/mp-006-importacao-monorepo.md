# MP-006 — Importação dos aplicativos autorizados como unidades independentes

**Executada, verificada e replantada em fast-forward sobre `origin/main` (`49ead060c65d8682716732fd8cf2407927d6c9c5`).** As cinco pastas originais (`KLEAD-main`, `ofertaativa-main`, `DmFlow-main`, `madison-main`, `volktra-editor-main`), os bundles em `.local-provenance/` e o manifesto aprovado (`artifact-sha256.json`) permanecem 100% intactos. Publicação em `origin/main` (`https://github.com/ricardosoli777/Suite-ImobOS`, visibilidade pública mantida) explicitamente autorizada por Rica, sem `--force`.

## 1. Estrutura Git criada em `main`

- **Ancestral oficial (`49ead06`)**: revisão remota anterior preservada sem reescrita (`49ead060c65d8682716732fd8cf2407927d6c9c5`).
- **Commit base (`f1e599bd714a`)**: base documental, `.gitignore`, `apps/core/README.md` (`8d4753b2ced2801c22ac3c15fc8c1e9abf0de86f`), `packages/design-system/README.md` (`2d02485833c1e9cd41bc2f6762e9cbb4bd67fd02`) e `packages/design-system/tokens.json` (`9c857a1c5921f6c9cc8374c93fc55fd74fa1ebab`).
- **Cinco commits individuais e revisáveis (um por aplicativo)**, todos com os seis trailers obrigatórios de proveniência (`Source-Repo`, `Source-Commit`, `Source-Tree`, `Source-License`, `Provenance-Bundle`, `Import-Scope`).

| Módulo | Destino | Commit em `main` | Commit de origem | Arquivos importados | Excluídos da seleção pública | Bundle de referência |
|---|---|---|---|---:|---:|---|
| `studio` | `apps/studio` | `c8f992dad042` | `e302613ca9a0a57d27e7be08d52794006a4ac6bc` | 291 | 0 | `studio.trees.bundle` |
| `madison` | `apps/madison` | `c59c3a45e6b3` | `12a4c389f0564110c7577801f8dfa3b903dbbb5e` | 2.580 | 1 | `madison.trees.bundle` |
| `dmflow` | `apps/dmflow` | `0ae0e605f6e9` | `dce510acea30b932269e6773f9ad8b1bb708b564` | 320 | 0 | `dmflow.trees.bundle` |
| `klead` | `apps/klead` | `5b66c06c5052` | `f62c7ddd4461df2aec660b8447053a5e0321dd4c` | 220 | 3 | `klead.trees.bundle` |
| `oferta-ativa` | `apps/oferta-ativa` | `0e5cb1b77e63` | `25b59a28d485ea99810a55cfc925f0c01f613894` | 87 | 3 | `oferta-ativa.trees.bundle` |
| **Total** | **`apps/*`** | **5 commits** | — | **3.498** | **7** | — |

## 2. Exclusões da seleção pública aplicadas (7 arquivos)

Os 7 arquivos abaixo **não existem em `apps/*` nem no índice Git**, mas continuam preservados intactos nas respectivas pastas originais:

- **Madison (1):** `infra/sandbox/Dockerfile` (receita incorpora binário Claude — `MP-002`).
- **KLEAD (3 — detectados pelo `.gitignore` interno durante a importação):**
  - `.claude/settings.local.json` (configuração local de ferramenta).
  - `contatos/processados/20260331_194023_teste.txt` e `20260331_194426_fucardo.txt` (arquivos de contatos/teste com sequências de 10+ dígitos já ignorados pelo `.gitignore` interno do KLEAD; mantidos fora da seleção pública conforme `MP-002` e Regra 7 de `AGENTS.md`).
- **Oferta Ativa (3):** `frontend/assets/silvio-santos-avatar-states.png`, `silvio-santos-face-welcome.png` e `silvio-santos-welcome.png` (imagem/personalidade de terceiro sem licença; substituir por ativos próprios antes da liberação).

O mapa canônico ([import-map.json](../../third-party/provenance/import-map.json)), o protocolo ([docs/monorepo.md](../monorepo.md)) e o relatório da [MP-005](mp-005-mapa-de-importacao.md) foram atualizados para refletir essas 7 exclusões (`3.325` incluir padrão, `173` revisar antes de publicação, `7` excluir da seleção pública).

## 3. Verificação independente e testes de referência

Executada por [verify_mp006_import.py](_evidence/verify_mp006_import.py) com evidência gravada em [mp-006-verification.json](_evidence/mp-006-verification.json) (e importação executada por [import_mp006_modules.py](_evidence/import_mp006_modules.py)):

- **Originais intactos:** `3.505/3.505` arquivos com SHA-256 idêntico à baseline da Fase 001.
- **Importados verificados:** `3.498/3.498` arquivos com SHA-256 **e** Git blob OID idênticos à `MP-003` (zero conversão CRLF/LF).
- **Fundação oficial (`apps/core` + `packages/design-system`):** `3/3` arquivos com Git blob SHA idêntico a `official-source.json`.
- **Higiene Git:** `0` arquivos proibidos rastreados (nenhum `.local-provenance/`, `.local-mp004/` ou `*-main/`).
- **Manifesto aprovado (`artifact-sha256.json`):** `17/17` entradas intactas.
- **Repetição da referência funcional (sem poluir `apps/`, com rede externa bloqueada):**
  - `apps/klead/dashboard/backend`: **`499/499` aprovados** (`0` falhas).
  - `apps/oferta-ativa/backend`: **`113/114` aprovados** (`1` falha esperada já presente na baseline `MP-004`: `test_attendant_activity_snapshot_without_running_campaign`). *Observação factual:* no Windows, o `pytest` do Oferta Ativa concluiu os 114 testes em `27,41s` e gravou `oferta.xml`/`oferta.log` completos (`1 failed, 113 passed, 4 warnings in 27.41s`), mas manteve o processo aberto no teardown após o resumo; o `verify_mp006_import.py` foi atualizado com `--reuse-junit` e timeout seguro para registrar essa ressalva sem travamento.
  - Paridade byte-a-byte com o laboratório `.local-mp004/` (onde os testes Node da `MP-004` foram executados com dependências instaladas): `dmflow` **`320/320`**, `madison` **`2.580/2.580`**, `studio` **`291/291`**.
- **Árvore `apps/` limpa após testes:** confirmado (`git status --short -- apps/` vazio).

## 4. Reversão e próximo passo

- **Reversão integral:** `git revert --no-edit 49ead06..HEAD` (ou criar branch a partir de `49ead060c65d8682716732fd8cf2407927d6c9c5`, sem `--force`, preservando pastas originais e bundles em `.local-provenance/`).
- **Reversão por módulo:** `git revert <commit-sha>` usando o SHA da tabela acima.
- **Publicação:** autorizada explicitamente por Rica em `origin/main` (`https://github.com/ricardosoli777/Suite-ImobOS`, visibilidade pública mantida).
- **Próximo passo:** **`MP-007`** (*Resolver versões imutáveis de imagens/ambientes e origem das compilações*).
