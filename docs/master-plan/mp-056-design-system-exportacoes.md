# MP-056 — Exportações canônicas v0.2 do Design System imobOS

**Executada e verificada localmente (sem Docker e sem alterar nenhum dos 5 aplicativos ou `review.html`).** Complementa o pacote canônico existente em [packages/design-system/](../../packages/design-system/README.md) mantendo `tokens.json` v0.2 intacto (`SHA-256: c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da`).

- **Fonte canônica imutável:** [tokens.json](../../packages/design-system/tokens.json)
- **Gerador determinístico (Node nativo, zero dependências):** [build-tokens.mjs](../../packages/design-system/scripts/build-tokens.mjs)
- **Prévia visual estática (offline):** [preview.html](../../packages/design-system/preview.html)
- **Script e evidência de verificação:** [verify_mp056_design_system.py](_evidence/verify_mp056_design_system.py) e [mp-056-verification.json](_evidence/mp-056-verification.json)

## 1. Artefatos gerados e preservados

| Artefato | Tipo | Finalidade |
|---|---|---|
| `packages/design-system/tokens.json` | Preservado | Hash canônico intacto (`c60d13c5...f7a96da`). |
| `packages/design-system/package.json` | Novo | Manifesto `@imobos/design-system` (`0.2.0`) com `exports` para CSS, JSON, ESM/TS e adaptadores. |
| `packages/design-system/scripts/build-tokens.mjs` | Novo | Gerador 100% determinístico em Node nativo (LF, versão e SHA-256 da fonte nos cabeçalhos). |
| `packages/design-system/tokens.css` | Gerado | Tokens `--imobos-*` (claro, escuro e `system`), foco visível `:focus-visible` e `prefers-reduced-motion`. |
| `packages/design-system/metadata.json` | Gerado | Espelho versionado com tripletas HSL exatas e navegação ordenada em `pt-BR`. |
| `packages/design-system/navigation.js` + `.d.ts` | Gerado | Exports ESM e declarações TypeScript compatíveis com React 18/19 e JS puro. |
| `packages/design-system/adapters/core.css` | Gerado | Casca base responsiva do dashboard raiz (`apps/core`). |
| `packages/design-system/adapters/klead.css` | Gerado | Mapeamento opt-in `--imobos-*` → `--wz-*` (React 19 / Tailwind 4). |
| `packages/design-system/adapters/dmflow.css` | Gerado | Mapeamento opt-in HSL exato (React 18 / Tailwind 3 / Radix). |
| `packages/design-system/adapters/madison.css` | Gerado | Mapeamento opt-in HSL exato para o seletor `product/legacy`. |
| `packages/design-system/adapters/studio.css` | Gerado | Mapeamento opt-in do chrome do Studio (`--fundo`, `--painel`, `--linha`, etc.) sem tocar canvas/WebGL. |
| `packages/design-system/adapters/oferta-ativa.css` | Gerado | CSS estático leve para Oferta Ativa (sem React, preserva eventos SIP/WebRTC). |
| `packages/design-system/preview.html` | Novo | Prévia local interativa (claro/escuro, contraste WCAG, adaptadores e teste de foco `Tab`). |
| `packages/design-system/README.md` | Atualizado | Guia de uso, regeneração e adoção reversível em `pt-BR`. |

*(Nenhum arquivo foi alterado em `apps/`, nos 3.505 arquivos originais ou nos 17 artefatos congelados do manifesto aprovado, incluindo `docs/master-plan/review.html`.)*

## 2. Auditoria real de contraste WCAG 2.2 AA

### Pares semânticos principais (`14/14` aprovados para texto normal `>= 4,5:1`)

| Par semântico | Tema claro | Razão (claro) | Tema escuro | Razão (escuro) | Status AA |
|---|---:|---:|---:|---:|---|
| `text / background` | `#17120f / #faf8f6` | `17.54:1` | `#faf7f5 / #17120f` | `17.42:1` | Aprovado |
| `text / surface` | `#17120f / #ffffff` | `18.59:1` | `#faf7f5 / #211c19` | `15.82:1` | Aprovado |
| `muted / background` | `#59524d / #faf8f6` | `7.24:1` | `#b8afa8 / #17120f` | `8.62:1` | Aprovado |
| `muted / surface` | `#59524d / #ffffff` | `7.67:1` | `#b8afa8 / #211c19` | `7.82:1` | Aprovado |
| `onPrimary / primary` | `#ffffff / #b7440b` | `5.46:1` | `#17120f / #ff9a63` | `8.90:1` | Aprovado |
| `primary / background` | `#b7440b / #faf8f6` | `5.16:1` | `#ff9a63 / #17120f` | `8.90:1` | Aprovado |
| `primary / surface` | `#b7440b / #ffffff` | `5.46:1` | `#ff9a63 / #211c19` | `8.08:1` | Aprovado |

### Acentos secundários de módulo (auditoria informativa)

| Módulo | Hex | Sobre superfície clara (`#ffffff`) | Sobre superfície escura (`#211c19`) | Regra |
|---|---|---:|---:|---|
| `studio` (Conteúdo) | `#ec4899` | `3.53:1` | `4.78:1` | Indicador secundário com rótulo/ícone |
| `ads` (Anúncios) | `#f97316` | `2.80:1` | `6.02:1` | Indicador secundário com rótulo/ícone |
| `dmflow` (Automação) | `#a855f7` | `3.96:1` | `4.26:1` | Indicador secundário com rótulo/ícone |
| `klead` (CRM) | `#3b82f6` | `3.68:1` | `4.59:1` | Indicador secundário com rótulo/ícone |
| `ofertaAtiva` (Prospecção) | `#22c55e` | `2.28:1` | `7.40:1` | Indicador secundário com rótulo/ícone |

*(A medição confirma que os acentos nunca devem ser usados como texto isolado nem como único indicador de estado, especialmente no tema claro.)*

## 3. Verificações executadas

- `verify_mp056_design_system.py`: **`12/12` checagens aprovadas** (`wcag_semantic_aa=True`, `hidden_hex=0`, `hsl_diff=0`, `build_tokens_idempotent=True`, `preview_html_offline_no_external_urls=True`).
- **Integridade dos originais:** `3.505/3.505` intactos (`docs/fase-001/evidencias/baseline-files.json`).
- **Integridade do manifesto aprovado:** `17/17` intactos (`docs/master-plan/_evidence/artifact-sha256.json`, incluindo `review.html`).

## 4. Reversão e próximos passos

- **Reversão:** remover o atributo `data-imobos-adapter` no aplicativo consumidor ou reverter este commit em `packages/design-system/`. Nenhuma alteração de dados, schemas ou regras de negócio foi realizada.
- **Próximos passos de aplicação:** **`MP-057`** (Studio), **`MP-058`** (Madison), **`MP-059`** (DMFlow), **`MP-060`** (KLEAD), **`MP-061`** (Oferta Ativa) e **`MP-062`** (dashboard raiz `apps/core`).
