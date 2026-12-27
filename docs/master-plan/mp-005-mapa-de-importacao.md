# MP-005 — Mapa de importação, preservação de histórico e inclusão revisada

**Executada e simulada localmente em modo somente-leitura sobre as fontes originais.** Nenhuma pasta original (`KLEAD-main`, `ofertaativa-main`, `DmFlow-main`, `madison-main`, `volktra-editor-main`) foi movida, renomeada ou alterada. Nenhum código foi importado para `apps/*`, nenhum repositório Git foi inicializado e nenhuma publicação remota ocorreu. A execução da `MP-006` aguarda autorização explícita de Rica.

O protocolo completo está em [docs/monorepo.md](../monorepo.md) e a definição legível por máquina em [third-party/provenance/import-map.json](../../third-party/provenance/import-map.json).

## 1. Resumo do mapa fixado

Destinos mapeados no monorepo `ricardosoli777/Suite-ImobOS` (referência oficial `49ead060c65d8682716732fd8cf2407927d6c9c5`):

- `apps/studio` ← `volktra-editor-main` (`e302613ca9a0a57d27e7be08d52794006a4ac6bc`, `AGPL-3.0`)
- `apps/madison` ← `madison-main/madison-main` (`12a4c389f0564110c7577801f8dfa3b903dbbb5e`, `v0.1.6`, `Apache-2.0` + `TRADEMARK.md`)
- `apps/dmflow` ← `DmFlow-main/DmFlow-main` (`dce510acea30b932269e6773f9ad8b1bb708b564`, `MIT`; MinIO separado `AGPL-3.0-only`)
- `apps/klead` ← `KLEAD-main/KLEAD-main` (`f62c7ddd4461df2aec660b8447053a5e0321dd4c`, proprietário com autorização expressa na `MP-002`)
- `apps/oferta-ativa` ← `ofertaativa-main/ofertaativa-main` (`25b59a28d485ea99810a55cfc925f0c01f613894`, proprietário com autorização expressa na `MP-002`)
- `apps/core` ← módulo novo (construção na `MP-062`; `README.md` oficial preservado)
- `packages/design-system` ← fundação oficial `v0.2` existente (2 arquivos conferidos por SHA)

## 2. Resultado da simulação determinística

Executada por [simulate_mp005_import_map.py](_evidence/simulate_mp005_import_map.py), com saída gravada em [mp-005-simulation.json](_evidence/mp-005-simulation.json):

| Módulo | Total | Incluir padrão | Revisar antes de publicação | Excluir da seleção pública | Arquivos preservados (`preserveFiles` + migrações) |
|---|---:|---:|---:|---:|---:|
| `studio` | 291 | 200 | 91 | 0 | 9/9 |
| `madison` | 2.581 | 2.511 | 69 | 1 | 48/48 |
| `dmflow` | 320 | 315 | 5 | 0 | 39/39 |
| `klead` | 223 | 215 | 5 | 3 | 7/7 |
| `oferta-ativa` | 90 | 84 | 3 | 3 | 6/6 |
| **Total** | **3.505** | **3.325** | **173** | **7** | **109/109** |

**Invariantes verificadas:**
- Integridade da baseline original: **`3.505/3.505`** arquivos com SHA-256 idêntico à Fase 001.
- Colisões de destino: **`0`**. Arquivos órfãos: **`0`**.
- Violações de exclusões globais: **`0`** (zero `.env` reais, chaves privadas, bancos ou backups incluídos).
- Integridade do manifesto aprovado (`artifact-sha256.json`): **`100%` intacto** (12 artefatos e 5 evidências).
- Bundles locais em `.local-provenance/`: **`8/8`** presentes e conferidos por SHA-256 (3 completos privados + 5 de árvores/commits).
- Placeholders oficiais `apps/*/README.md`: **`6/6`** reconciliados explicitamente.

## 3. Principais riscos identificados e mitigados

1. **Histórico privado do KLEAD com banco antigo:** `klead-complete.git` contém referência histórica a um banco SQLite legado descontinuado. Por isso, a `MP-006` usará commits de árvore verificada (`snapshot-with-provenance-trailers`), mantendo os bundles completos privados fora do Git público.
2. **Históricos parciais externos:** `madison.git` (16 objetos não textuais retidos) e `studio.git` (43 objetos não textuais retidos) continuam preservados localmente em `.local-provenance/`, sem risco de quebra de checkouts offline no monorepo.
3. **Colisão dos 5 `README.md`:** todos os 5 módulos com código-fonte possuem `README.md` na raiz e colidem com os guias de entrada em `apps/*/README.md` do repositório oficial. Regra fixada: o `README.md` original da aplicação vence e é preservado intacto; os guias da suíte ficam em `docs/modulos/*.md` (ou `IMOBOS.md`).
4. **Exclusões imediatas da seleção pública (7 arquivos — `3.498` importados na `MP-006`):**
   - `apps/madison/infra/sandbox/Dockerfile` (incorpora binário Claude — `MP-002`).
   - `apps/klead/.claude/settings.local.json` (configuração local de ferramenta ignorada pelo `.gitignore` interno do KLEAD).
   - `apps/klead/contatos/processados/20260331_194023_teste.txt` e `20260331_194426_fucardo.txt` (arquivos de contatos/teste com sequências de 10+ dígitos ignorados pelo `.gitignore` interno do KLEAD; excluídos conforme `MP-002` e Regra 7 de `AGENTS.md`).
   - `apps/oferta-ativa/frontend/assets/silvio-santos-avatar-states.png`, `silvio-santos-face-welcome.png` e `silvio-santos-welcome.png` (imagem/personalidade de terceiro sem licença; substituir antes da liberação).
5. **Ajuste técnico de exclusão global (`/secrets/`):** a regra não ancorada `secrets/` casava incorretamente com os 7 arquivos TypeScript de gestão/criptografia de chaves em `madison/packages/core/madison/secrets/*.ts`. A regra foi ancorada como `/secrets/` na raiz do módulo, mantendo os 7 fontes preservados.
6. **Triagem dos 32 candidatos sensíveis:** inspecionados todos os 32 registros de `sensitive-candidate-locations.json` (1 em DMFlow, 31 em Madison) — **30 fixtures de testes unitários**, **1 comentário explicativo** e **1 URL fictícia em CI**. Nenhum segredo real encontrado.

## 4. Próximo passo e preservação

- Nenhuma alteração foi feita nas pastas originais, no plano aprovado ou no remoto `Suite-ImobOS`.
- A `MP-006` (importação controlada dos aplicativos em unidades independentes em branch isolada) aguarda autorização específica de Rica.
