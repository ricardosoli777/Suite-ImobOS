# Monorepo imobOS — mapa e protocolo de importação (MP-005)

**Estado:** mapa fixado e simulado localmente (`MP-005`). Nenhuma pasta original foi movida, renomeada ou alterada, nenhum código foi importado para `apps/*` e nenhuma publicação ocorreu no GitHub. A execução da importação (`MP-006`) depende de autorização explícita de Rica.

Este documento consolida o protocolo oficial de [Suite-ImobOS](https://github.com/ricardosoli777/Suite-ImobOS) (revisão `49ead060c65d8682716732fd8cf2407927d6c9c5`), a proposta da [Fase 001](fase-001/03-monorepo-proposal.md) e os resultados verificados de [MP-002](master-plan/mp-002-direitos-de-distribuicao.md), [MP-003](master-plan/mp-003-proveniencia.md) e [MP-004](master-plan/mp-004-testes-de-referencia.md). A definição legível por máquina está em [third-party/provenance/import-map.json](../third-party/provenance/import-map.json).

## 1. Estrutura canônica e mapa origem → destino

| Ordem | Destino | Origem local | Repositório de origem | Commit exato | Arquivos | Licença / condição | Limite de dependências preservado |
|---:|---|---|---|---|---:|---|---|
| 0 | `apps/core` | Ausente (módulo novo) | `ricardosoli777/Suite-ImobOS` | — | — | A definir na construção (`MP-062`) | Novo serviço independente |
| 1 | `apps/studio` | `volktra-editor-main` | `o-dev-oculto/volktra-editor` | `e302613ca9a0a57d27e7be08d52794006a4ac6bc` | 291 | `AGPL-3.0` | `npm` (`package-lock.json`) |
| 2 | `apps/madison` | `madison-main/madison-main` | `zernio-dev/madison` (`v0.1.6`) | `12a4c389f0564110c7577801f8dfa3b903dbbb5e` | 2.581 | `Apache-2.0` + `TRADEMARK.md` | `pnpm 12.29` (`pnpm-lock.yaml`, `pnpm-workspace.yaml`) |
| 3 | `apps/dmflow` | `DmFlow-main/DmFlow-main` | `ricardosoli777/DmFlow` | `dce510acea30b932269e6773f9ad8b1bb708b564` | 320 | `MIT` (MinIO separado: `AGPL-3.0-only`) | `npm workspace` (`package-lock.json`) |
| 4 | `apps/klead` | `KLEAD-main/KLEAD-main` | `ricardosoli777/KLEAD` | `f62c7ddd4461df2aec660b8447053a5e0321dd4c` | 223 | Proprietário (autorizado pelo titular na MP-002) | `Python 3.12` (`requirements.txt`) + `npm` (`dashboard/frontend`) |
| 5 | `apps/oferta-ativa` | `ofertaativa-main/ofertaativa-main` | `ricardosoli777/ofertaativa` | `25b59a28d485ea99810a55cfc925f0c01f613894` | 90 | Proprietário (autorizado pelo titular na MP-002) | `Python 3.11` (`backend/requirements.txt`) + `npm` (`frontend`) |
| — | `packages/design-system` | Fundação oficial v0.2 | `ricardosoli777/Suite-ImobOS` | `49ead060c65d8682716732fd8cf2407927d6c9c5` | 2 | Fundação oficial existente | Tokens independentes de framework |

`MailLead` permanece explicitamente fora do escopo. As pastas originais (`*-main` e `volktra-editor-main`) permanecem intactas no workspace.

## 2. Independência de gerenciadores e travamentos

- **Sem workspace único na raiz.** Cada módulo mantém seus próprios `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `requirements.txt`, `Dockerfile`, scripts, migrações e suítes de testes.
- **Execução por diretório.** Comandos de build e teste executam com `cwd` no respectivo módulo (ou pacote interno), preservando as relações relativas dos workspaces de `dmflow` e `madison`.
- **Migrações preservadas intactas:** 27 arquivos `migration.sql` do Prisma em `apps/dmflow/packages/db/prisma/migrations/` e 25 arquivos SQL do Drizzle em `apps/madison/packages/core/drizzle/`.

## 3. Política de preservação de histórico

A importação da `MP-006` usará o método **`snapshot-with-provenance-trailers`**: cada módulo entra em um commit de árvore verificada isolado em branch própria (`feat/mp-006-import-<modulo>`), com trailers obrigatórios:

```text
Source-Repo: <url>
Source-Commit: <sha-exato>
Source-Tree: <tree-sha>
Source-License: <resumo-licenca>
Provenance-Bundle: <arquivo-bundle-local>
Import-Scope: <escopo-revisado>
```

**Justificativa técnica e de segurança:**

1. **Risco comprovado em histórico privado:** o repositório completo local de `KLEAD` (`klead-complete.git`) contém referência histórica a um banco SQLite legado descontinuado. Mesclar histórico bruto privado em repositório público exporia dados/bancos antigos.
2. **Históricos parciais externos:** `madison.git` retém 16 objetos históricos não textuais (`madison-withheld.json`) e `studio.git` retém 43 (`studio-withheld.json`). Importar histórico parcial não garantiria checkouts históricos offline.
3. **Preservação integral local:** todos os bundles (`*-complete.bundle` e `*.trees.bundle`) e cópias Git permanecem preservados em `.local-provenance/` (fora do Git público), com SHA-256 conferidos na simulação da `MP-005`.

## 4. Resolução de colisão de `README.md`

O commit oficial `49ead060c65d8682716732fd8cf2407927d6c9c5` possui 6 placeholders `apps/*/README.md`, e todos os 5 módulos com código-fonte também possuem `README.md` próprio na raiz:

- **Nos 5 módulos importados (`studio`, `madison`, `dmflow`, `klead`, `oferta-ativa`):** o `README.md` original da aplicação **vence e é preservado intacto** em `apps/<modulo>/README.md`.
- **Guias de entrada da suíte:** nunca sobrescrevem o `README.md` original. Permanecem referenciados em `docs/modulos/*.md` (e, caso útil na `MP-006`, podem coexistir como `apps/<modulo>/IMOBOS.md`).
- **Em `apps/core/README.md`:** preserva-se o README oficial da suíte (módulo novo sem código importado).

## 5. Exclusões e revisões antes de publicação

### Exclusões globais permanentes
`.local-provenance/`, `.local-mp004/`, `.env`, `.env.*` (permitindo apenas `.env.example` e `.env.schema`), `*.pem`, `*.key`, `*.p12`, `*.sqlite`, `*.sqlite3`, `*.db`, `*.dump`, `backups/`, `/secrets/` (ancorado na raiz para não excluir o código-fonte `apps/madison/packages/core/madison/secrets/*.ts`), `node_modules/`, `.venv/`, `__pycache__/`.

### Exclusões específicas da seleção pública (`excludeFromPublicSelection` — 7 arquivos)
- `apps/madison/infra/sandbox/Dockerfile`: receita incorpora binário Claude (MP-002) — mantida fora da seleção pública até comprovar direitos de empacotamento.
- `apps/klead/.claude/settings.local.json`: configuração local de ferramenta já ignorada pelo `.gitignore` interno do KLEAD — mantida fora da seleção pública e preservada na pasta original.
- `apps/klead/contatos/processados/20260331_194023_teste.txt` e `20260331_194426_fucardo.txt`: arquivos de contato/teste contendo sequências de 10+ dígitos já ignorados pelo `.gitignore` interno do KLEAD — excluídos da seleção pública conforme `MP-002` e Regra 7 de `AGENTS.md`, preservados na pasta original.
- `apps/oferta-ativa/frontend/assets/silvio-santos-avatar-states.png`, `silvio-santos-face-welcome.png`, `silvio-santos-welcome.png`: imagem/personalidade de terceiro sem licença — excluir da seleção pública e substituir por ativos próprios antes da liberação.

*(Exclusões preventivas registradas: fontes comerciais do Windows e Kit Premium não estão no snapshot local de `volktra-editor-main`; o histórico antigo privado do `KLEAD` permanece retido fora do Git público pela política de histórico.)*

### Itens marcados para revisão antes de release público (`MP-079`)
- **Studio:** `interface/publico/vozes-ia/*.mp3` (12 amostras), `.github/readme/**` (incl. 2 MP4), `interface/{icone.ico,icone.png,logo.jpg}`, `motor/modelos/rosto-rfb640.onnx`.
- **Madison:** `apps/landing/public/brand/**`, `apps/web/public/brand/**`, `apps/landing/public/madison-showcase.mp4`, `apps/*/app/opengraph-image.png`, `apps/*/app/twitter-image.png`, `apps/web/public/platform-logos/**`, `apps/web/public/agent-logos/**`, `apps/landing/public/landing/**` (adequação `TRADEMARK.md` / marca própria **Anúncios imobOS** na `MP-054`).
- **DMFlow:** `artifacts/qa/dmflow-fluxo-diagnostico.png`, `docs/assets/readme-banner.{png,svg}`, `frontend/public/{logo-wordmark.svg,logo.svg}`.
- **KLEAD:** `docs/assets/klead-banner.png`, `dashboard/frontend/public/{icon-192.png,icon-512.png,icon-512-maskable.png,apple-icon.png}`.
- **Oferta Ativa:** `frontend/assets/ricardo-soares-caricatura.webp`, `frontend/assets/shyn.png`, `frontend/vendor/sip.js` (`SIP.js/0.20.0`).

## 6. Triagem dos 32 candidatos sensíveis

Todas as 32 ocorrências registradas em [sensitive-candidate-locations.json](fase-001/evidencias/sensitive-candidate-locations.json) (1 em DMFlow, 31 em Madison) foram inspecionadas: **30 são fixtures de testes unitários**, **1 é comentário explicativo** (`apps/server/src/codebase.ts:180`) e **1 é URL fictícia de teste em CI** (`.github/workflows/backup.yml:96`). **Nenhum segredo real** foi encontrado nos 3.505 arquivos locais.

## 7. Visibilidade do repositório, gate para `MP-006` e reversão

- O repositório `ricardosoli777/Suite-ImobOS` estava **público** na auditoria. A decisão sobre visibilidade permanece com Rica; nenhuma alteração remota, commit ou push ocorre na `MP-005`.
- **Gate de entrada para `MP-006`:** simulação [mp-005-simulation.json](master-plan/_evidence/mp-005-simulation.json) aprovada com `3.505/3.505` hashes intactos, `0` colisões, `0` órfãos, manifesto aprovado intacto e bundles verificados, além de **autorização específica de Rica** para executar a `MP-006`.
- **Reversão da `MP-005`:** estritamente documental; remover os arquivos criados pela `MP-005` e restaurar `docs/master-plan/execucao.md` sem qualquer efeito sobre fontes originais, bundles ou repositório remoto.
