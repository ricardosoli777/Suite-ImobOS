# Design System — proposta inicial

Objetivo: uma identidade visual sem reescrever os componentes nem a lógica de negócio. Usar tokens CSS e configuração de tema; adaptar cada frontend incrementalmente. O banner em docs/assets/banner.svg define a direção visual inicial, não uma marca registrada ou manual final.

| Token | Escuro | Claro |
|---|---|---|
| background | #17120f | #faf8f6 |
| surface | #211c19 | #ffffff |
| border | #3d342f | #ded8d3 |
| text | #faf7f5 | #17120f |
| muted | #b8afa8 | #59524d |
| primary | #ff9a63 | #b7440b |
| on-primary | #17120f | #ffffff |

Tipografia proposta: Inter, com fallback de sistema. Ícones Lucide (validar licenças). Foco visível, contraste WCAG AA, nenhuma informação apenas por cor, navegação por teclado e responsividade. Densidade adequada a inbox, CRM e discador.

| Módulo | Cor de acento ilustrativa |
|---|---|
| CRM | #3b82f6 |
| Oferta Ativa | #22c55e |
| DMFlow | #a855f7 |
| Ads | #f97316 |
| Studio | #ec4899 |

Acentos são identificação secundária, não substituem cores semânticas e devem ser ajustados por contraste.

## Organização no monorepo
A fundação proposta está em [packages/design-system](../packages/design-system/README.md). A ordem visual e de navegação é Studio, Ads, DMFlow, KLEAD e Oferta Ativa. O pacote não deve ser aplicado aos aplicativos antes da auditoria, revisão e aceite.

## Contratos
- Menu lateral, cabeçalho, breadcrumbs, estados de carregamento, vazios e erros comuns.
- Tokens de espaçamento, borda, radius, tipografia, foco, status e dark/light.
- Compartilhar configuração e assets versionados; evitar importar bibliotecas incompatíveis no Oferta Ativa.
- Sem copiar interfaces proprietárias. Migrar telas aos poucos, comparar screenshots e testar comportamento.
- Implementação e escolha de componentes aguardam auditoria e aprovação estética.
