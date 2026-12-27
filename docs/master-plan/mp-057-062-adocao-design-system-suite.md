# MP-057 a MP-062 — Adoção completa do Design System v0.2 na suíte imobOS

**Executada e verificada localmente (sem Docker e sem adicionar dependências).** Estende a fundação canônica v0.2 (`packages/design-system/`, `SHA-256: c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da`) para **todos os 6 módulos da suíte imobOS** através de arquivos `imobos-theme.css` autocontidos sincronizados deterministicamente e ativação opt-in via `data-imobos-adapter`, preservando o build e a reversão independentes de cada aplicativo.

- **Sincronizador:** [sync-apps.mjs](../../packages/design-system/scripts/sync-apps.mjs) (`npm run sync --prefix packages/design-system`)
- **Evidência transversal:** [mp-057-062-verification.json](_evidence/mp-057-062-verification.json)
- **Script de validação:** [verify_suite_design_system.py](_evidence/verify_suite_design_system.py)

## 1. Cobertura por módulo

| Tarefa | Módulo | Tema sincronizado | Alterações principais | Reversão |
|---|---|---|---|---|
| `MP-056` | Design System | — | Especificidade `html[data-imobos-adapter="..."]`, `@layer base` (Madison), `sync-apps.mjs` e script `"sync"` em `package.json`. | Reverter commit em `packages/design-system/`. |
| `MP-057` | **Studio** (Conteúdo) | `apps/studio/interface/publico/imobos-theme.css` | `data-imobos-adapter="studio" data-imobos-theme="dark"`, `<title>imobOS Studio</title>`, link `/imobos-theme.css` após `/tema.css`. **Preservados:** `#lateral-nav` (7 itens), 26 `data-tela`, canvas/WebGL e motor. | Remover atributo `data-imobos-adapter` e `<link>`. |
| `MP-058` | **Madison** (Anúncios) | `apps/madison/apps/web/app/imobos-theme.css` | `data-imobos-adapter="madison"` em `<html>` e `@import './imobos-theme.css';` em `globals.css`. **Preservados:** `data-look="v2"`, `product-tokens.css` intocado, gráficos e aprovações humanas. | Remover atributo e `@import`. |
| `MP-059` | **DMFlow** (Automação) | `apps/dmflow/frontend/app/imobos-theme.css` | `data-imobos-adapter="dmflow"` em `<html>` e `@import "./imobos-theme.css";` em `globals.css`. **Preservados:** `themeBootstrap`, `.dark`, React 18, Tailwind 3, Radix e React Flow. | Remover atributo e `@import`. |
| `MP-060` | **KLEAD** (CRM) | `apps/klead/dashboard/frontend/app/imobos-theme.css` | `data-imobos-adapter="klead" data-imobos-theme="light"`, `@import "./imobos-theme.css";`, `--color-wz-*` ligados a `var(--wz-*)` e `<body>` em `var(--wz-bg)`/`var(--wz-text)`. **Preservados:** SDR, CRM, roleta, inbox, Zernio v2 e demais regras. | Remover atributo, `@import` e restaurar cores fixas. |
| `MP-061` | **Oferta Ativa** (Prospecção) | `apps/oferta-ativa/frontend/styles/imobos-theme.css` | `data-imobos-adapter="oferta-ativa" data-imobos-theme="light"` e link `styles/imobos-theme.css?v=1` em `index.html` e `atendimento.html`. **Preservados:** `agent.js`, `app.js`, `styles/tokens.css` e eventos SIP/WebRTC. | Remover atributo e `<link>`. |
| `MP-062` | **Core** (Dashboard raiz) | `apps/core/app/imobos-theme.css` | Dashboard independente em Next.js `16.2.10` / React `19.2.4` com ordem oficial (`Visão geral → Conteúdo → Anúncios → Automação → CRM → Prospecção → Conexões → Configurações`), URLs por subdomínio único, alternador Claro/Escuro/Sistema, prévia RBAC, sem `<iframe>` e estado `Não verificado`. | Remover/reverter `apps/core/` (módulos seguem acessíveis diretamente). |

## 2. Resultados das validações locais

| Módulo / Suite | Verificação executada | Resultado |
|---|---|---|
| **Design System (`MP-056`)** | `verify_mp056_design_system.py` | **`12/12` aprovados** (`wcag_semantic_aa=True`, `hidden_hex=0`, `hsl_diff=0`). |
| **Transversal (`MP-057`–`MP-062`)** | `verify_suite_design_system.py` | **`8/8` aprovados** (`wiring=True`, `hidden_hex=0`, `studio_loose=0`, `forbidden_dirs=0`). |
| **Studio (`MP-057`)** | Regra estática de `aparencia.test.mjs` (zero `font-size`/`border-radius` com `px` solto) | **`0` violações**. |
| **Madison (`MP-058`)** | Compilação `app/globals.css` via `@tailwindcss/postcss` | **`exit=0`** (`468.488` bytes, `adapter=true`, `tokens=true`, `layer=true`, `charts=true`). `product-tokens.css` intocado. |
| **DMFlow (`MP-059`)** | `tsc --noEmit` + compilação `app/globals.css` via `postcss-import` + Tailwind 3 + `autoprefixer` | **`exit=0` / `exit=0`** (`37.764` bytes, `adapter=true`, `tokens=true`, `dark=true`). *(Build Next.js completo depende de acesso a `fonts.googleapis.com` para `Inter`, indisponível no sandbox offline.)* |
| **KLEAD (`MP-060`)** | `npm run lint` + `npm run build` (laboratório isolado com backup/restauração) | **`exit=0` / `exit=0`**. |
| **Oferta Ativa (`MP-061`)** | Integridade dos HTMLs + `git diff` vazio em `agent.js`, `app.js` e `styles/tokens.css` | **Aprovado**. |
| **Core (`MP-062`)** | `node --test apps/core/tests/module-registry.test.mjs` + `tsc --noEmit` + `next build --webpack` | **`3/3` testes**, **`exit=0`**, **`exit=0`** (`5/5` páginas estáticas geradas em `823ms`). |
| **Integridade global** | `baseline-files.json` e `artifact-sha256.json` | **`3.505/3.505` originais** e **`17/17` artefatos aprovados** (inclui `review.html`). |

## 3. Limites desta entrega (homologação futura)

- A homologação visual final em navegador real com todos os backends conectados, **OIDC/IdP** (`MP-019`/`MP-020`), adaptadores somente leitura de saúde (`MP-063`) e implantação em **Docker Swarm** na VPS continuam sendo etapas próprias.
- No `Core`, o seletor de perfil RBAC na barra lateral é apenas uma prévia visual de navegação; a autorização real é exercida pelo IdP e por cada aplicativo.
- Nenhum segredo, métrica fictícia ou `<iframe>` permanente foi adicionado.
