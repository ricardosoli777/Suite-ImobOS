# imobOS Core — Dashboard raiz (`MP-062`)

**Implementado localmente (sem Docker).** Dashboard raiz independente da suíte imobOS utilizando o Design System canônico v0.2 ([packages/design-system](../../packages/design-system/README.md)) e navegação direta por subdomínios, sem `<iframe>` permanente e sem métricas fictícias.

- **Responsabilidade:** visão geral, navegação ordenada (**Conteúdo → Anúncios → Automação → CRM → Prospecção**), referências somente leitura de conexões e preferências de tema.
- **Endereço:** raiz do domínio configurado em `NEXT_PUBLIC_SUITE_ROOT_DOMAIN` (padrão oficial `imobos.win` — `ADR-022`: `https://imobos.win`, `https://studio.imobos.win`, `https://ads.imobos.win`, `https://dmflow.imobos.win`, `https://crm.imobos.win`, `https://oferta.imobos.win`).
- **Stack:** Next.js `16.2.10`, React `19.2.4`, TypeScript `5` (sem dependências de UI externas).
- **Design System:** `app/imobos-theme.css` sincronizado por `node packages/design-system/scripts/sync-apps.mjs`.

## Arquivos principais

| Arquivo | Responsabilidade |
|---|---|
| `package.json` | Scripts `dev`, `build`, `start` e `test` (`node --test`). |
| `lib/module-registry.ts` | Ordem oficial dos 8 itens, resolução de URLs por subdomínio, filtro RBAC e referências de conexões (`unverified`). |
| `components/SuiteShell.tsx` | Casca responsiva, link de acessibilidade "Pular para o conteúdo principal", alternador Claro/Escuro/Sistema e prévia RBAC. |
| `app/layout.tsx` / `app/globals.css` | Ativação `data-imobos-adapter="core"` e estilos base em `pt-BR`. |
| `app/page.tsx` | Visão geral com os 5 módulos em ordem oficial e estado `Não verificado`. |
| `app/connections/page.tsx` | Central somente leitura de referências de conexões (sem segredos). |
| `app/settings/page.tsx` | Diagnóstico do domínio raiz e versão/SHA-256 do Design System v0.2. |
| `tests/module-registry.test.mjs` | Validação automatizada da ordem oficial, paridade com `metadata.json`, ausência de métricas fictícias e ausência de `<iframe>`. |

## Limites atuais

- Adaptadores somente leitura de saúde/métricas pertencem à **`MP-063`**.
- Autenticação real (OIDC/IdP) pertence às **`MP-019`/`MP-020`**; o seletor RBAC no menu lateral é apenas prévia visual de navegação.
- Cada módulo continua acessível diretamente pelo próprio subdomínio mesmo se o Core estiver indisponível.

## Documentação relacionada

- [Especificação](../../docs/modulos/core.md)
- [Plano de Design System](../../docs/master-plan/04-design-system-plan.md)
- [Protocolo do monorepo](../../docs/monorepo.md)
