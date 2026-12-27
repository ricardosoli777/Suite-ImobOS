# Design System — proposta inicial

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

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

## Contratos
- Menu lateral, cabeçalho, breadcrumbs, estados de carregamento, vazios e erros comuns.
- Tokens de espaçamento, borda, radius, tipografia, foco, status e dark/light.
- Compartilhar configuração e assets versionados; evitar importar bibliotecas incompatíveis no Oferta Ativa.
- Sem copiar interfaces proprietárias. Migrar telas aos poucos, comparar screenshots e testar comportamento.
- Implementação e escolha de componentes aguardam auditoria e aprovação estética.


## Phase 001 implementation boundary

The official repository already contains packages/design-system/README.md and tokens.json v0.2 at revision49ead060c65d8682716732fd8cf2407927d6c9c5. Reuse that foundation; do not recreate it. This local workspace has not imported its implementation. See [per-screen adoption plan](master-plan/04-design-system-plan.md) and the pinned source snapshot. Share versioned CSS token semantics/assets first. DMFlow uses React18/Tailwind3, KLEAD React19/Tailwind4, Madison different React19/Next16/TS7 releases, and OA/Studio use custom static UIs. No universal component-package import or dependency upgrade is approved. Existing module tokens/components stay in their own applications.
