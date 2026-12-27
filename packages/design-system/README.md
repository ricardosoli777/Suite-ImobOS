# imobOS Design System — v0.2

Fundação canônica independente de framework para toda a suíte imobOS. A fonte única da verdade é [tokens.json](tokens.json) (`v0.2`, SHA-256 `c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da`), **preservada sem alterações**.

- **Especificação original:** [docs/design-system.md](../../docs/design-system.md)
- **Plano de adoção por tela (`MP-056`–`MP-062`):** [04-design-system-plan.md](../../docs/master-plan/04-design-system-plan.md)
- **Relatório e validação WCAG AA (`MP-056`):** [mp-056-design-system-exportacoes.md](../../docs/master-plan/mp-056-design-system-exportacoes.md)
- **Prévia visual estática (abrir localmente no navegador):** [preview.html](preview.html)

## Arquivos do pacote

| Arquivo | Origem | Finalidade |
|---|---|---|
| `tokens.json` | Canônico (imutável) | Fonte única v0.2 de tipografia, temas claro/escuro, acentos, espaçamento, raios e ordem de navegação. |
| `scripts/build-tokens.mjs` | Gerador (Node nativo) | Gera todas as exportações de forma determinística, sem dependências externas. |
| `tokens.css` | Gerado | Variáveis CSS `--imobos-*`, temas claro/escuro/`system`, `:focus-visible` e `prefers-reduced-motion`. |
| `metadata.json` | Gerado | Metadados estruturados com versão, hash da fonte, tripletas HSL e navegação em `pt-BR`. |
| `navigation.js` / `navigation.d.ts` | Gerado | Exports ESM + tipos TypeScript da ordem oficial de navegação (`pt-BR`), temas e acentos. |
| `adapters/core.css` | Gerado | Base responsiva da casca do dashboard raiz (`apps/core`). |
| `adapters/klead.css` | Gerado | Mapeamento opt-in `--imobos-*` → `--wz-*` (React 19 / Next.js / Tailwind 4). |
| `adapters/dmflow.css` | Gerado | Mapeamento opt-in HSL exato (React 18 / Tailwind 3 / Radix). |
| `adapters/madison.css` | Gerado | Mapeamento opt-in HSL exato para o seletor `product/legacy`. |
| `adapters/studio.css` | Gerado | Mapeamento opt-in do chrome do Studio (`--fundo`, `--painel`, `--linha`, etc.) sem tocar canvas/WebGL. |
| `adapters/oferta-ativa.css` | Gerado | CSS estático leve para Oferta Ativa (sem React, preserva eventos SIP/WebRTC). |
| `preview.html` | Prévia local | Alternância claro/escuro, tabela real de contraste WCAG 2.2 AA, adaptadores e teste de foco por teclado. |

> **Regra de manutenção:** nunca edite manualmente `tokens.css`, `metadata.json`, `navigation.js`, `navigation.d.ts` ou `adapters/*.css`. Altere apenas o gerador (ou a fonte após aprovação explícita) e execute novamente o build.

## Como regenerar

```bash
node packages/design-system/scripts/build-tokens.mjs
```

Ou via `package.json`:

```bash
npm run build --prefix packages/design-system
```

## Ordem oficial de navegação (`pt-BR`)

1. **Visão geral** (`overview`)
2. **Conteúdo** (`studio` · acento secundário `#ec4899`)
3. **Anúncios** (`ads` · Madison · acento secundário `#f97316`)
4. **Automação** (`dmflow` · acento secundário `#a855f7`)
5. **CRM** (`klead` · acento secundário `#3b82f6`)
6. **Prospecção** (`oferta-ativa` · acento secundário `#22c55e`)
7. **Conexões** (`connections`)
8. **Configurações** (`settings`)

*(Os acentos de módulo são apenas identificação visual complementar — nunca o único indicador de estado — e vêm sempre acompanhados de rótulo.)*

## Como adotar um adaptador de forma reversível

1. Importe `tokens.css` e o adaptador do módulo (ex.: `adapters/klead.css`).
2. Ative o atributo `data-imobos-adapter="<modulo>"` no contêiner raiz desejado (e `data-imobos-theme="light" | "dark" | "system"`).
3. Para reverter imediatamente, remova o atributo `data-imobos-adapter` sem tocar em regras de negócio, schemas ou dados.

A adoção individual nos aplicativos acontece nas tarefas **`MP-057`** (Studio), **`MP-058`** (Madison), **`MP-059`** (DMFlow), **`MP-060`** (KLEAD), **`MP-061`** (Oferta Ativa) e **`MP-062`** (Core).
