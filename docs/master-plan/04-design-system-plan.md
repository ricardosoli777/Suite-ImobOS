# Aplicação do Design System existente e proposta visual

**A fundação canônica já existe.** Reutilizar [packages/design-system oficial](https://github.com/ricardosoli777/Suite-ImobOS/tree/49ead060c65d8682716732fd8cf2407927d6c9c5/packages/design-system), tokens.json v0.2 e a [fonte verificada](_evidence/official-source.json). Não criar biblioteca, pacote ou metodologia paralelos. Idioma principal de interfaces e documentação: pt-BR.

## Tokens e exportações

| Família existente | Fundação | Estratégia |
|---|---|---|
| Tipografia | Inter, system-ui, sans-serif | Preservar alternativas; empacotar fonte somente com direitos/disponibilidade verificados |
| Cores semânticas | background/surface/border/text/muted/primary/onPrimary claro/escuro | Alias para variáveis locais; não alterar significados de estados de negócio |
| Acentos | Studio rosa/Ads laranja/DMFlow roxo/KLEAD azul/Oferta Ativa verde | Identificação de navegação; nunca único indicador de estado |
| Espaçamento | xs4/sm8/md16/lg24/xl32 | Adaptar escalas localmente |
| Raios | sm4/md8/lg12 | Variantes das primitivas existentes |
| Navegação | overview/studio/ads/dmflow/klead/oferta-ativa/connections/settings | Categorias na ordem oficial, sem confundir com cronograma técnico |

Complementar o mesmo pacote com CSS gerado, metadados tipados e adaptadores opcionais. Novos tokens de perigo/sucesso/aviso/foco/elevação exigem mapear significados e aprovação; não substituir v0.2 por paleta arbitrária. Saída gerada identifica versão/hash da fonte e não é editada manualmente.

## Adaptação por framework

| Aplicativo | Primitivas atuais | Adaptação | Limite |
|---|---|---|---|
| KLEAD | AppHeader/AppShell/PageHeaderShell/ErrorBoundary; globals.css --wz-*; Tailwind4 | Mapear --wz-bg/surface/text/border; manter @theme; retirar valores fixos por tela | Sem reescrever DOM/eventos/SDR/CRM; páginas públicas/legais/checkout com regras próprias |
| DMFlow | components/ui cva/Radix, globals.css, Tailwind3, lib/theme.ts | Variáveis HSL/RGB compatíveis; preservar variantes/ajuda/refs | Manter React18; sem binários React19 |
| Madison | Tokens product/legacy e CSS gerado; ui/ai-elements | Mapear semântica no seletor visual existente e regenerar pelo fluxo original | Preservar gráficos/chat/aprovações/editores e avisos |
| Oferta Ativa | index.html/atendimento.html/agent.js e CSS estático | CSS leve/tokens/navegação, preservando seletores e eventos SIP | Sem impor React; testar teclado/áudio |
| Studio | interface/publico/*.css/*.js e data-tela | Alias tema/programa/editor/mídia/ferramentas; nome Studio e estados seguros servidor | Preservar canvas/WebGL/geometria/texto/exportação/motores |
| Core | Aplicativo novo | Consumir CSS oficial; reutilizar primitivas com direitos verificados | Sem Design System duplicado ou métricas inventadas |

## Inventário de telas e componentes

85 telas/visões:27 páginas KLEAD,14 DMFlow,16 Madison,2 HTML Oferta Ativa e26 data-tela Studio. Foram encontrados262 arquivos de componentes/módulos/estilos; isso não equivale a262 widgets distintos em execução. Há793 símbolos de funções candidatas no levantamento estático, sem alegação de componentes únicos ou cobertura funcional.

Catálogos individuais: [telas](_evidence/screens.json), [unidades](_evidence/components.json), [símbolos](_evidence/inline-components.json). Rotas podem ter aliases, proteção e estado dinâmico. Studio usa seções de interface/publico/index.html; Oferta Ativa concentra estados em dois HTMLs. Grupos Next são retirados das URLs exibidas, mantendo caminho original.

## Famílias reutilizáveis

| Família | Reutilização | Adaptação/evidência |
|---|---|---|
| Estrutura/menu/cabeçalho/caminho | Componentes atuais e metadados oficiais | Recolhimento responsivo/foco de rota; exceções em login/páginas legais |
| Botão/campo/seletor/diálogo | Primitivas locais | Tokens, desabilitado/ocupado/erro, foco/teclado |
| Tabelas/listas/cartões | Listagem/paginação existentes | Densidade/contraste/refluxo; filtros/ações preservados |
| Fluxos/canvas/editores | Implementação integral | Tema fora do canvas quando possível; não alterar arraste/coordenadas/mídia exportada |
| Inbox/chat/áudio | Conversas/compositor/reprodutor atuais | Contraste/rolagem; não quebrar não lidos/envio/respostas automáticas |
| Funil/CRM/roleta | Arraste/estado/permissões | Somente tokens/estrutura; comparação comportamental |
| Relatórios/gráficos | Componentes atuais | Rótulos consistentes; sem dados/atribuição inventados |
| Avisos/vazio/erro | Padrões de mensagens atuais | Texto pt-BR, erro sem segredo e indisponibilidade explícita |
| Login/configurações | Propriedade/RBAC e OIDC novo | Tarefa de segurança separada; estilo não remove proteção |
| Telefonia | SIP/WebRTC existentes | Preservar permissões de microfone/dispositivo e ciclo da chamada |
| Prévia/exportação | Motor/saída atuais | Tema da interface não altera paleta/fonte/layout da mídia do cliente |

## Dashboard e navegação

[review.html](review.html) contém proposta interativa exclusiva de planejamento com tokens oficiais claros/escuros, troca de tema e categorias. Ordem: **Conteúdo → Anúncios → Automação → CRM → Prospecção**. Conteúdo Studio; Anúncios Madison; Automação DMFlow; CRM KLEAD; Prospecção Oferta Ativa.

Estrutura proposta: menu persistente, identificação de domínio/módulo/workspace, acesso ordenado aos cinco módulos, área de estado inicialmente não verificado, referências de conexões e revisão. Produto usa subdomínios, sem iframes permanentes. A proposta não acessa hosts não configurados nem envia requisições a provedores.

Indicadores mostram indisponibilidade até existir fonte verificada. Sem contagens fictícias de leads/vendas/gastos/usuários/saúde, ou conexão/instalação presumida. Textos principais em pt-BR; identificadores técnicos originais preservados.

## Acessibilidade e regressão

Teclado, foco visível, leitores de tela, zoom/refluxo, movimento reduzido, erros claros e contraste WCAG AA. Texto normal4,5:1 e grande3:1; componentes/estados exigem avaliação própria. [Orientação W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

Calcular combinações reais. Usar rótulos/ícones junto às cores; preservar avisos de marca/provedor e licenças de fontes/mídia. Aprovar proposta, adaptar por família, registrar antes/depois e testar regressões. Reverter tema restaura adaptador/versão anteriores sem tocar dados.

## Telas individuais

“Adaptar” preserva o fluxo; remoção de disparos pertence somente à tarefa própria KLEAD.

| Aplicativo | Rota/visão | Fonte existente | Tarefa | Tratamento |
|---|---|---|---|---|
| DMFlow | `/contacts` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/contacts/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/documentation` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/documentation/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/flows` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/flows/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/flows/[id]` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/flows/[id]/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/inbox` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/inbox/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/integrations` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/integrations/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/links` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/links/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/settings` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/settings/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/settings/team` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/settings/team/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/triggers` | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/triggers/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/login` | `DmFlow-main/DmFlow-main/frontend/app/login/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/login/verify` | `DmFlow-main/DmFlow-main/frontend/app/login/verify/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| DMFlow | `/register` | `DmFlow-main/DmFlow-main/frontend/app/register/page.tsx` | MP-059 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/admin/auditoria` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/admin/auditoria/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/admin` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/admin/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/assignments` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/assignments/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/c/[token]` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/c/[token]/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/change-password` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/change-password/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/crm` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/dashboard/[id]` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/dashboard/[id]/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/excluirdados` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/excluirdados/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/guide` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/guide/videos` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/videos/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/instances/new` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/new/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/instances/[id]/crm` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/crm/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/instances/[id]/inbox` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/instances/[id]` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/login` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/login/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/planos/[slug]` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/planos/[slug]/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/plans` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/plans/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/privacidade` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/privacidade/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/profile` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/profile/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/roleta` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/roleta/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/settings/ai` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/ai/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/settings/meta` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/meta/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/sobre` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/sobre/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/supervisao` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/supervisao/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/termos` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/termos/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| KLEAD | `/users` | `KLEAD-main/KLEAD-main/dashboard/frontend/app/users/page.tsx` | MP-060 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/ad-accounts` | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/brain` | `madison-main/madison-main/apps/web/app/(app)/brain/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/chat` | `madison-main/madison-main/apps/web/app/(app)/chat/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/` | `madison-main/madison-main/apps/web/app/(app)/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/reports` | `madison-main/madison-main/apps/web/app/(app)/reports/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/reports/[id]` | `madison-main/madison-main/apps/web/app/(app)/reports/[id]/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/rules` | `madison-main/madison-main/apps/web/app/(app)/rules/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/settings` | `madison-main/madison-main/apps/web/app/(app)/settings/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/setup` | `madison-main/madison-main/apps/web/app/(app)/setup/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/setup/your-data` | `madison-main/madison-main/apps/web/app/(app)/setup/your-data/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/admin` | `madison-main/madison-main/apps/web/app/admin/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/delete-workspace` | `madison-main/madison-main/apps/web/app/delete-workspace/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/join` | `madison-main/madison-main/apps/web/app/join/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/login` | `madison-main/madison-main/apps/web/app/login/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/waitlist` | `madison-main/madison-main/apps/web/app/waitlist/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Madison | `/workspace-deleted` | `madison-main/madison-main/apps/web/app/workspace-deleted/page.tsx` | MP-058 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| OfertaAtiva | `/atendimento.html` | `ofertaativa-main/ofertaativa-main/frontend/atendimento.html` | MP-061 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| OfertaAtiva | `/index.html` | `ofertaativa-main/ofertaativa-main/frontend/index.html` | MP-061 | Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework |
| Studio | `view:inicio` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:novo` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:animado` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:cortes` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:cortesanim` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:tutorial` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:carrossel` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:thumb` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:roteiro` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:lista` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:voz` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:gravar` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:gerarvoz` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:sons` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:estilos` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:transicoes` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:fontes` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:cenasusuario` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:midia` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:biblioteca` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:perfis` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:marca` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:youtube` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:ias` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:saude` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |
| Studio | `view:atualizacao` | `volktra-editor-main/interface/publico/index.html` | MP-057 | Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos |

## Arquivos de componentes, módulos e estilos

| Aplicativo | Arquivo | Tratamento | Revisão exigida |
|---|---|---|---|
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/automation-check-result.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/automation-diagnostics.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/contact-filters.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/contact-search.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/ai-flow-creator.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/deletable-edge.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-canvas.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-node.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-results.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-review-panel.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-review.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-simulator.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/media-picker.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/node-inspector.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/node-palette.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/router-inspector.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/template-preview.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/webhook-settings.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/integration-keys.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/layout/app-footer.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/layout/sidebar-nav.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/link-attribution.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/theme-picker.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/badge.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/button.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/card.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/info-tooltip.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/stat-card.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/usage-guide.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/variable-picker.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/zernio-connection-card.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppHeader.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppShell.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/ErrorBoundary.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/PageHeaderShell.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/BrandMarks.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/BuiltOnZernio.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/CatWordmark.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/ChatLink.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/Features.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/FinalCta.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/FitScene.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/Footer.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/Hero.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/HeroCat.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/HeroStage.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/InstallCommand.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/mocks/BrainMock.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/mocks/ChatMock.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/mocks/parts.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/mocks/TrackMock.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/PixelIcon.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/ProductShot.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/RunIt.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/ScrollTheme.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/StarLink.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/SupportChat.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/ui.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/useLiveCat.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/landing/components/useSlides.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/admin-ui/chart-style.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/admin-ui/ChartCard.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/admin-ui/InfoTip.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/change-fields.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/change-labels.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/change-values.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/types.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/ad-copy-block.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/ad-copy.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopyBlock.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/attachments.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/code-block.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/conversation.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/message.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/prompt-input.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/reasoning.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ai-elements/shimmer.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/dashboard/PageHeader.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/dashboard/signed-out/signed-out.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/dashboard/use-is-new-look.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/MatchBar.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/rule-condition-words.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/rule-diagram-model.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleConditions.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleDiagram.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/AgentLogo.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppProviders.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppShell.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/CatIcon.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/CloudSignIn.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/CornerBadge.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/LiveCat.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/LocalSignIn.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/LocalSignInForm.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/madison-icons.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/MadisonMark.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/nav.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/NoticeBar.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/PageOpened.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/ProblemPage.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/SetupFrame.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/SignInButton.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/SignInFrame.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/SupportChat.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/ThemeMenuRow.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/ThemeProvider.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/TopBar.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/UserMenu.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/ZernioButton.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/shell/ZernioLogo.tsx` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/badge.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/button.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/callout.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Fluxo sensível: verificar regressão funcional |
| Madison | `madison-main/madison-main/apps/web/components/ui/card.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/checkbox.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/choice-tile.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/close-button.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/close-success-notices.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/collapsible.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/confirm-context.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/confirm-dialog.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/CopyIdChip.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/count.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/custom-icons/SquaresThreeCircle.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/DataTable.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-picker.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-range-picker.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-time-picker.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-types.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/dialog.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/disabled-reason.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/dismiss-lock.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-header.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-shell.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-step-host.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-step.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-swap.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/drop-stray-clicks-of-outside-tap.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/dropdown-menu.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/early-click-script.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/early-click.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-illustration/drawings.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-illustration/empty-illustration.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-illustration/motion.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-illustration/pages.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/field-row.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-dropdown.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/fit-chips.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/flag-tile.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/focus-on-open.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-fields.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-types.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/icons.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/input.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/label.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-search.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-grid.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-parts.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-types.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/look-icon.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/marks.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/month-grid.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/motion.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/option-with-description.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/pagination.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/phosphor-icon.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/popover.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/portal-container.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/quiet-boundary.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/range-calendar.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/recipe-overrides.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/resize-handle.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/responsive-label.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/return-focus-on-close.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/run-instead-of-link.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/saved-mark.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/search-input.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/section-header.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/section.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/select.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/sheet-back-button.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/sheet.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/sidebar.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/sonner.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/spinner.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/stat-tile.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/status-dot.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/status-pill.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/sub-nav.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/switch.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/textarea.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/time-picker.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/tooltip.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/use-has-more.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/use-whole-rows-at-rest.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/use-windowed-rows.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/validate-form-view.ts` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/virtual-list.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/ui/wait-status.tsx` | Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos | Verificar regressão visual e de interação |
| Madison | `madison-main/madison-main/apps/web/components/website/v2/flags.ts` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| OfertaAtiva | `ofertaativa-main/ofertaativa-main/frontend/agent.js` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| OfertaAtiva | `ofertaativa-main/ofertaativa-main/frontend/app.js` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/andamento.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/animado-rotas.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/aovivo.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/atualizacoes.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/avisos-windows.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/biblioteca.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/cenas-usuario.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/contas-ia.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/duracoes.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/edicao-claude.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/editor-cenas.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| Studio | `volktra-editor-main/interface/editor-tela.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Fluxo sensível: verificar regressão funcional |
| Studio | `volktra-editor-main/interface/envio.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/gerar-voz.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/ias.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/imagem-ia.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/janela.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/limpeza.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/marcas.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/midia.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/miniaturas.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/perfis.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/recorte.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/reserva.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/revisao.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/roteiro-claude.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/saude.mjs` | Preservar componente/módulo; aplicar adaptador local de tokens e estrutura | Verificar regressão visual e de interação |
| Studio | `volktra-editor-main/interface/publico/avisos.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/cenas-usuario.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/cenas.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/editor.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/editor.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/envio.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/ferramentas.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/ferramentas.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/gerar-voz.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/inicio.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/inicio.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/midia.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/midia.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/oficina.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/perfis.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/programa.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/programa.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/rascunho.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/tema.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/tema.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/thumb-ia.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/thumb-opcoes.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/youtube.css` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |
| Studio | `volktra-editor-main/interface/publico/youtube.js` | Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização | Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor |

## Símbolos de componentes incorporados

Candidatos estáticos, sem afirmar execução ou unicidade de componentes. Os nomes e linhas mantêm a fonte original.

| Aplicativo | Fonte | Símbolo | Linha | Tarefa | Tratamento |
|---|---|---|---|---|---|
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/contacts/page.tsx` | `ContactsPage` | 16 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/documentation/page.tsx` | `Example` | 8 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/documentation/page.tsx` | `DocumentationPage` | 23 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/flows/page.tsx` | `FlowsPage` | 19 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/flows/[id]/page.tsx` | `FlowEditorPage` | 26 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/inbox/page.tsx` | `InboxPage` | 29 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/integrations/page.tsx` | `IntegrationsPage` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/layout.tsx` | `DashboardLayout` | 13 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/links/page.tsx` | `LinksPage` | 24 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/page.tsx` | `OverviewPage` | 47 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/page.tsx` | `HealthCard` | 172 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/settings/page.tsx` | `SettingsPage` | 15 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/settings/team/page.tsx` | `TeamPage` | 16 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/triggers/page.tsx` | `TriggersPage` | 65 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/(dashboard)/triggers/page.tsx` | `TriggerRow` | 484 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/error.tsx` | `ApplicationError` | 4 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/layout.tsx` | `RootLayout` | 15 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/login/page.tsx` | `LoginForm` | 13 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/login/page.tsx` | `LoginPage` | 85 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/login/verify/page.tsx` | `VerifyForm` | 12 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/login/verify/page.tsx` | `VerifyPage` | 64 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/providers.tsx` | `Providers` | 7 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/register/page.tsx` | `RegisterForm` | 10 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/app/register/page.tsx` | `RegisterPage` | 80 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/automation-check-result.tsx` | `AutomationCheckResult` | 11 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/automation-diagnostics.tsx` | `AutomationDiagnostics` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/contact-filters.tsx` | `ContactFilters` | 5 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/contact-search.tsx` | `ContactSearch` | 4 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/ai-flow-creator.tsx` | `AIFlowCreator` | 27 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/deletable-edge.tsx` | `DeletableEdge` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-canvas.tsx` | `FlowCanvas` | 12 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-node.tsx` | `FlowNode` | 58 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-results.tsx` | `FlowResults` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-review-panel.tsx` | `FlowReviewPanel` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-review.tsx` | `FlowReview` | 9 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/flow-simulator.tsx` | `FlowSimulator` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/media-picker.tsx` | `MediaPicker` | 8 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/node-inspector.tsx` | `NodeInspector` | 22 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/node-palette.tsx` | `NodePalette` | 35 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/router-inspector.tsx` | `RouterInspector` | 9 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/template-preview.tsx` | `TemplatePreview` | 37 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/flow-editor/webhook-settings.tsx` | `WebhookSettings` | 5 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/integration-keys.tsx` | `IntegrationKeys` | 8 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/layout/app-footer.tsx` | `AppFooter` | 1 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/layout/sidebar-nav.tsx` | `SidebarNav` | 27 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/link-attribution.tsx` | `LinkAttribution` | 5 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/theme-picker.tsx` | `ThemeProvider` | 6 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/theme-picker.tsx` | `ThemePicker` | 29 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/badge.tsx` | `Badge` | 18 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/card.tsx` | `Card` | 3 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/card.tsx` | `CardHeader` | 12 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/card.tsx` | `CardTitle` | 16 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/card.tsx` | `CardContent` | 20 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/info-tooltip.tsx` | `InfoTooltip` | 12 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/stat-card.tsx` | `StatCard` | 4 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/usage-guide.tsx` | `UsageGuide` | 7 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/ui/variable-picker.tsx` | `VariablePicker` | 15 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| DMFlow | `DmFlow-main/DmFlow-main/frontend/components/zernio-connection-card.tsx` | `ZernioConnectionCard` | 16 | MP-059 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/admin/auditoria/page.tsx` | `AuditoriaPage` | 38 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/admin/page.tsx` | `AdminPage` | 34 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/assignments/page.tsx` | `AssignmentsPage` | 51 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/c/[token]/page.tsx` | `PublicConfirmationPage` | 7 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/change-password/page.tsx` | `ChangePasswordPage` | 6 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `IdentityValue` | 88 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `WhatsAppBoldPreview` | 153 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `FollowupDot` | 161 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `FollowupBeacon` | 173 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `LeadCard` | 206 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `LeadModal` | 412 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `ColumnCapiBadge` | 1671 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `ColumnModal` | 1691 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `NewLeadModal` | 1793 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `AddToListaPopover` | 1935 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `CrmPageInner` | 2017 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/crm/page.tsx` | `CrmPage` | 2868 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/dashboard/[id]/page.tsx` | `StatCard` | 22 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/dashboard/[id]/page.tsx` | `SectionHeader` | 36 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/dashboard/[id]/page.tsx` | `DashboardPage` | 51 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/excluirdados/page.tsx` | `ExclusaoDadosPage` | 8 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/page.tsx` | `StepCard` | 294 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/page.tsx` | `GuideSection` | 316 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/page.tsx` | `GuidePage` | 363 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/videos/page.tsx` | `VideoCard` | 10 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/videos/page.tsx` | `PlayerModal` | 70 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/videos/page.tsx` | `VideoForm` | 133 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/guide/videos/page.tsx` | `GuideVideosPage` | 207 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/new/page.tsx` | `NewInstance` | 10 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/crm/page.tsx` | `InstanceCrmPage` | 6 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/page.tsx` | `InboxPage` | 83 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/Polls.tsx` | `PollEditor` | 22 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/Polls.tsx` | `PollManager` | 154 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/Polls.tsx` | `PollComposer` | 227 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/inbox/Polls.tsx` | `PollResults` | 309 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `HelpField` | 95 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `CountdownBar` | 147 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `MetaIntegrationCard` | 193 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `CredentialsModal` | 645 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `CampaignPreviewModal` | 1165 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `NumberField` | 1286 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx` | `InstancePage` | 1317 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/layout.tsx` | `RootLayout` | 24 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/login/page.tsx` | `LoginPage` | 5 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/page.tsx` | `ProgressBar` | 36 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/page.tsx` | `Home` | 52 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/planos/[slug]/CheckoutForm.tsx` | `CheckoutForm` | 7 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/planos/[slug]/page.tsx` | `PlanoPage` | 26 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/plans/page.tsx` | `PlansPage` | 43 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/plans/page.tsx` | `PlansPageInner` | 51 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/privacidade/page.tsx` | `PrivacidadePage` | 6 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/profile/page.tsx` | `ProfilePage` | 38 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/ai/page.tsx` | `AiSettingsPage` | 17 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/meta/page.tsx` | `InfoCard` | 9 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/meta/page.tsx` | `MetaSettingsPage` | 21 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/sobre/page.tsx` | `SobrePage` | 23 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/supervisao/page.tsx` | `SupervisaoPage` | 81 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/termos/page.tsx` | `TermosPage` | 6 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/app/users/page.tsx` | `UsersPage` | 25 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppHeader.tsx` | `AppHeader` | 60 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppShell.tsx` | `AppShell` | 9 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| KLEAD | `KLEAD-main/KLEAD-main/dashboard/frontend/components/PageHeaderShell.tsx` | `PageHeaderShell` | 11 | MP-060 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/AccountFacts.tsx` | `Fact` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/AccountFacts.tsx` | `AccountFacts` | 32 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/AdAccountsView.tsx` | `ZernioProblem` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/AdAccountsView.tsx` | `AdAccountsView` | 89 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ad-accounts/page.tsx` | `AdAccountsPage` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/AssetPreview.tsx` | `Loaded` | 9 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/AssetPreview.tsx` | `AssetPreview` | 28 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/AssetsView.tsx` | `Placeholder` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/AssetsView.tsx` | `AssetCard` | 25 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/AssetsView.tsx` | `AssetsView` | 66 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainCanvas.tsx` | `BrainNodeCard` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainCanvas.tsx` | `Legend` | 190 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainCanvas.tsx` | `MapControls` | 213 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainCanvas.tsx` | `BrainCanvas` | 228 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainFile.tsx` | `BrainFile` | 25 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `Plain` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `LinkList` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `Learnings` | 64 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `OpenQuestions` | 81 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `LargePreview` | 92 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainSheet.tsx` | `BrainSheet` | 218 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `ModeToggle` | 161 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `PathList` | 232 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `ExportFirst` | 264 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `ImportDialog` | 300 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `BigImportDialog` | 399 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainTransfer.tsx` | `BrainTransfer` | 609 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainView.tsx` | `Summary` | 77 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainView.tsx` | `Toolbar` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainView.tsx` | `BrainView` | 164 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainWaiting.tsx` | `TryAgain` | 24 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/BrainWaiting.tsx` | `BrainWaiting` | 53 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/FilesView.tsx` | `FolderPath` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/FilesView.tsx` | `Branch` | 58 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/FilesView.tsx` | `FilesView` | 141 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/page.tsx` | `BrainPage` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/StorageView.tsx` | `StorageCallout` | 77 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/StorageView.tsx` | `ImportCallout` | 103 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/StorageView.tsx` | `Meter` | 134 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/StorageView.tsx` | `DeleteDialog` | 165 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/brain/StorageView.tsx` | `StorageView` | 251 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CampaignDetail.tsx` | `Section` | 24 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CampaignDetail.tsx` | `StaffNote` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CampaignDetail.tsx` | `CampaignDetail` | 67 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CampaignDetail.tsx` | `CampaignDetailPanel` | 178 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CampaignSheet.tsx` | `CampaignSheet` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ChangesList.tsx` | `ChangeFilters` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ChangesList.tsx` | `FieldDiff` | 129 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ChangesList.tsx` | `ChangeDetails` | 148 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ChangesList.tsx` | `ChangesList` | 240 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `Lines` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `Shown` | 44 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `RoutineChange` | 62 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `RoutineDelete` | 94 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `AlertChange` | 116 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `ChatDelete` | 132 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `RoutineCreate` | 148 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `ActionRequest` | 154 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `RoutineTitle` | 183 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `ChatTitle` | 191 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ActionRequest.tsx` | `ActionTitle` | 199 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `ObjectMeta` | 142 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `ObjectRow` | 170 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `AccountBlock` | 258 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `PlatformBlock` | 318 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `ImpactLines` | 420 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `Footer` | 438 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `BatchList` | 511 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangesPanel.tsx` | `AdChangesPanel` | 546 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangeSummary.tsx` | `CountTable` | 68 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangeSummary.tsx` | `WhereList` | 129 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangeSummary.tsx` | `BudgetList` | 223 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangeSummary.tsx` | `SummaryPart` | 241 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/AdChangeSummary.tsx` | `AdChangeSummary` | 255 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogChip.tsx` | `CatalogIcon` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogChip.tsx` | `CatalogChip` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogMenu.tsx` | `CatalogList` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogMenu.tsx` | `CatalogMenu` | 78 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogMenu.tsx` | `CatalogField` | 110 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CatalogMenu.tsx` | `CatalogText` | 134 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `Copy` | 199 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `Ids` | 208 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `PreviewCard` | 214 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `ChangeBody` | 256 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `StateChip` | 312 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `FoldedLines` | 329 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `FoldedWarnings` | 352 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChangeLine.tsx` | `ChangeLine` | 371 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatReportDemo.tsx` | `ChatReportDemo` | 14 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `UserImages` | 81 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `AssistantBlock` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `AssistantBlocks` | 141 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `FixButton` | 166 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `WaitButton` | 181 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `ErrorNote` | 201 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `TurnEnd` | 232 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `StateWord` | 242 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `UserEntry` | 251 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `Entry` | 315 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `Working` | 468 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `TurnClock` | 497 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `LongStep` | 510 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `ThreadLoading` | 514 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatThread.tsx` | `ChatThread` | 526 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ChatView.tsx` | `ChatView` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/Composer.tsx` | `AttachedAssets` | 59 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/Composer.tsx` | `AddAssetsButton` | 85 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/Composer.tsx` | `DraftField` | 95 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/Composer.tsx` | `SendOrInterrupt` | 122 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/Composer.tsx` | `Composer` | 164 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RenameInput` | 118 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `PanelHeader` | 147 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `NewRow` | 157 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `SelectionHeader` | 169 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `MoveItems` | 210 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RowActions` | 240 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `AttentionMark` | 292 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineMark` | 308 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `FoldButton` | 319 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `ConversationRow` | 359 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `FolderRow` | 473 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `DraftRow` | 535 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `ConversationList` | 545 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineMenu` | 596 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineStatus` | 627 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineRuns` | 653 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineRow` | 697 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `RoutineList` | 746 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ConversationSidebar.tsx` | `ConversationSidebar` | 769 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/CustomTools.tsx` | `CustomTools` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/DeletedChatsDialog.tsx` | `DeletedRow` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/DeletedChatsDialog.tsx` | `DeletedChatsDialog` | 62 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/DeletedRoutinesDialog.tsx` | `DeletedRow` | 18 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/DeletedRoutinesDialog.tsx` | `DeletedRoutinesDialog` | 52 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/FollowUps.tsx` | `FollowupDialog` | 58 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/FollowUps.tsx` | `ChatContextBar` | 153 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `ChartTooltip` | 38 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `Plot` | 111 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `Legend` | 159 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `Card` | 180 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `Fallback` | 198 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChart.tsx` | `MadisonChart` | 216 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MadisonChat.tsx` | `MadisonChat` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/McpStatus.tsx` | `Dot` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/McpStatus.tsx` | `McpStatus` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/MessageEditor.tsx` | `MessageEditor` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/page.tsx` | `ChatPage` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/PushedChanges.tsx` | `Values` | 67 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/PushedChanges.tsx` | `PushedRow` | 93 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/PushedChanges.tsx` | `PushedChangesPanel` | 128 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/PushedChanges.tsx` | `PublishedFilesList` | 153 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/QueuedMessages.tsx` | `QueuedMessages` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ChartBlock` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ReportBody` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ReportActionBar` | 99 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ReportArtifactCard` | 115 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ReportsProvider` | 167 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ReportArtifact.tsx` | `ReportDrawer` | 175 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `Mark` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `QuestionField` | 48 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `QuestionSteps` | 134 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `QuestionForm` | 163 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `PermissionInput` | 241 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `ToolName` | 273 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `PermissionForm` | 282 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `PlanDocument` | 338 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `PlanForm` | 347 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `SettledPlan` | 399 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RequestCard.tsx` | `RequestCard` | 456 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineCalendar.tsx` | `DayColumn` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineCalendar.tsx` | `RoutineCalendar` | 53 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineDialog.tsx` | `RoutineDialog` | 77 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineFields.tsx` | `PlatformSelect` | 86 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineFields.tsx` | `CampaignPicker` | 118 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineFields.tsx` | `RoutineDatesPicker` | 224 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RoutineFields.tsx` | `DayPicker` | 367 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RowsTable.tsx` | `RowsTable` | 14 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/RunWithDatesDialog.tsx` | `RunWithDatesDialog` | 14 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ShownText.tsx` | `ShownText` | 9 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedChangesSidebar.tsx` | `KnowledgePanel` | 96 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedChangesSidebar.tsx` | `ReportsPanel` | 170 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedChangesSidebar.tsx` | `StagedChangesSidebar` | 239 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedChangesSidebar.tsx` | `StagedChangesBar` | 434 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedFiles.tsx` | `Diff` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedFiles.tsx` | `StagedFileRow` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/StagedFiles.tsx` | `ChangedFiles` | 104 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/SubagentsMarker.tsx` | `SubagentsMarker` | 32 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/TokenField.tsx` | `TokenField` | 166 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `Step` | 64 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `Output` | 95 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `CommandLine` | 113 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `PlainText` | 123 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `Diff` | 133 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `FileContent` | 139 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `Todos` | 174 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `ArgumentList` | 218 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `RowsOutput` | 247 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `McpOutput` | 269 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `McpTool` | 286 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `GenericTool` | 297 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `PublishedReport` | 313 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `ToolSteps` | 334 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/ToolCall.tsx` | `ToolCall` | 367 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/chat/WorkingMark.tsx` | `WorkingMark` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/CheckProblem.tsx` | `CheckProblemNotice` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/AnthropicKeyPanel.tsx` | `AnthropicKeyPanel` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/ClaudeLoginCard.tsx` | `ClaudeLoginCard` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/ClaudeSignIn.tsx` | `ClaudeSignIn` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/ClaudeSignIn.tsx` | `ClaudeSignInRow` | 53 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/CommandLine.tsx` | `CommandLine` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/claude-login/SubscriptionLogin.tsx` | `SubscriptionLogin` | 72 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ComparisonBars.tsx` | `ComparisonBars` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/Dropdown.tsx` | `Dropdown` | 9 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/error.tsx` | `AppError` | 6 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FeedbackButtons.tsx` | `FeedbackButtons` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FeedbackButtons.tsx` | `FeedbackNote` | 65 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FeedTab.tsx` | `FeedTab` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `FilterField` | 30 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `SeverityFilter` | 65 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `ShowClearedToggle` | 70 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `FilterButton` | 75 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `ListActions` | 111 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/filters.tsx` | `PlatformTabs` | 131 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/Focus.tsx` | `OverviewSkeleton` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/Focus.tsx` | `Focus` | 112 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FocusList.tsx` | `Row` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FocusList.tsx` | `FocusSkeleton` | 79 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/FocusList.tsx` | `FocusList` | 97 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HealthCard.tsx` | `ReviewDot` | 79 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HealthCard.tsx` | `ScheduleRow` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HealthCard.tsx` | `Stat` | 216 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HealthCard.tsx` | `StatusOverview` | 266 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HealthCard.tsx` | `HealthCard` | 287 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HistoryList.tsx` | `HistoryFilters` | 25 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/HistoryList.tsx` | `HistoryList` | 69 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/job-status.tsx` | `JobError` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/JobsTable.tsx` | `StatusExplanation` | 41 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/JobsTable.tsx` | `JobsTable` | 158 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `ReviewControl` | 106 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `MadisonSummary` | 139 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `IntentBadge` | 207 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `ShownHeadlines` | 227 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `ItemFilters` | 398 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/KeywordsTab.tsx` | `KeywordsTab` | 424 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/layout.tsx` | `AppLayout` | 29 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/MadisonDashboard.tsx` | `Loading` | 71 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/MadisonDashboard.tsx` | `MadisonDashboard` | 84 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/MadisonDemo.tsx` | `MadisonDemo` | 72 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/Markdown.tsx` | `Markdown` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/DeviceSignIn.tsx` | `CodeToType` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/DeviceSignIn.tsx` | `OtherWays` | 64 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/DeviceSignIn.tsx` | `DeviceSignIn` | 109 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/model-need.tsx` | `ModelNeedProvider` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelKeyFields.tsx` | `ModelKeyFields` | 59 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelLine.tsx` | `ModelLine` | 9 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelNotice.tsx` | `ModelNotice` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelPanel.tsx` | `HostedModel` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelPanel.tsx` | `HostedPanel` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelPanel.tsx` | `ModelPanel` | 85 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelPanel.tsx` | `PanelContent` | 118 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelProviderPanel.tsx` | `Section` | 41 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelProviderPanel.tsx` | `CustomEndpoint` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelProviderPanel.tsx` | `ModelProviderPanel` | 151 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/ProviderKeyField.tsx` | `ProviderKeyField` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/model-provider/SubscriptionWay.tsx` | `SubscriptionWay` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/MonitoringTab.tsx` | `MonitoringTab` | 54 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/not-found.tsx` | `AppNotFound` | 3 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/OpenProblems.tsx` | `OpenProblems` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/page.tsx` | `MonitoringPage` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/paged-list.tsx` | `ErrorBanner` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/paged-list.tsx` | `EmptyState` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/paged-list.tsx` | `ListSkeleton` | 69 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/paged-list.tsx` | `ListPager` | 224 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/platform.tsx` | `AllPlatformsIcon` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/platform.tsx` | `PlatformLogo` | 97 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/platform.tsx` | `PlatformBadge` | 109 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemDetail.tsx` | `SectionTitle` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemDetail.tsx` | `MadisonReview` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemDetail.tsx` | `ProblemDetail` | 76 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemDrawer.tsx` | `ProblemDrawer` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsByCheck.tsx` | `ProblemsByCheck` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsPanel.tsx` | `ProblemFilters` | 32 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsPanel.tsx` | `ProblemRow` | 73 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsPanel.tsx` | `AllClear` | 182 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsPanel.tsx` | `ProblemsList` | 204 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ProblemsPanel.tsx` | `ProblemsPanel` | 259 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCampaignTable.tsx` | `MadisonSays` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCampaignTable.tsx` | `CampaignTableSkeleton` | 76 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCampaignTable.tsx` | `CampaignTable` | 94 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCampaignTable.tsx` | `CampaignMetrics` | 113 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `Tile` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `Tiles` | 50 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `FoldedFigures` | 71 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `ReportHeader` | 82 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `Proposals` | 142 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `Watchlist` | 170 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `MoreFromMadison` | 189 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `MadisonRead` | 209 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `NoRead` | 257 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportCard.tsx` | `ReportCard` | 283 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/reports/page.tsx` | `ReportsPage` | 6 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/reports/[id]/page.tsx` | `MadisonReportPage` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/reports/[id]/ReportPage.tsx` | `ReportPage` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportSections.tsx` | `ReportSection` | 3 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ReportSections.tsx` | `BulletSection` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ConditionsField.tsx` | `Choice` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ConditionsField.tsx` | `DaysAgo` | 92 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ConditionsField.tsx` | `ConditionRow` | 147 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ConditionsField.tsx` | `GroupBars` | 315 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ConditionsField.tsx` | `ConditionsField` | 467 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/DeleteRule.tsx` | `DeleteRule` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/DraftConditions.tsx` | `DraftConditions` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/FiltersField.tsx` | `FiltersField` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/FollowSwitch.tsx` | `FollowSwitch` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/NewRuleButton.tsx` | `NewRuleButton` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/page.tsx` | `RulesPage` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/QuietHoursField.tsx` | `QuietHoursField` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ReviewDialog.tsx` | `Review` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ReviewDialog.tsx` | `ReviewFoot` | 98 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ReviewDialog.tsx` | `ReviewDialog` | 168 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleApprovals.tsx` | `RuleApprovals` | 45 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleDetail.tsx` | `RuleDetail` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleDialog.tsx` | `RuleDialog` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleDialog.tsx` | `DraftPreview` | 688 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleFacts.tsx` | `RuleFacts` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleLog.tsx` | `RuleLog` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleName.tsx` | `RuleName` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleProposalCard.tsx` | `RuleProposalCard` | 41 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleRow.tsx` | `RuleRow` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RulesNeed.tsx` | `RulesNeed` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleSuggestions.tsx` | `RuleSuggestions` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RulesView.tsx` | `RulesView` | 58 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RulesView.tsx` | `MissingRule` | 347 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RulesView.tsx` | `RuleList` | 370 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleWords.tsx` | `OpenModel` | 42 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/RuleWords.tsx` | `WriteRule` | 58 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ScopeField.tsx` | `Picker` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/ScopeField.tsx` | `ScopeField` | 100 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/StopAutomatic.tsx` | `StopAutomatic` | 79 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/unchecked.tsx` | `Empty` | 123 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/rules/UsualSpendRow.tsx` | `UsualSpendRow` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ScopeFilters.tsx` | `DaysFilter` | 30 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/ScopeFilters.tsx` | `ScopeFields` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AccessBar.tsx` | `AccessBar` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AccessBar.tsx` | `ToZernio` | 71 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AccessBar.tsx` | `ZernioEnded` | 95 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AccessBar.tsx` | `AdsLoginEnded` | 118 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AccessBar.tsx` | `NoRight` | 151 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AgentTimePanel.tsx` | `AgentTimePanel` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AgentTimePanel.tsx` | `TimeOfToday` | 41 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/AlertsBehindNotice.tsx` | `AlertsBehindNotice` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckSaveState.tsx` | `AlertList` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckSaveState.tsx` | `CheckSaveState` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckTimesPanel.tsx` | `Choice` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckTimesPanel.tsx` | `NextRuns` | 83 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckTimesPanel.tsx` | `TimesForm` | 101 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CheckTimesPanel.tsx` | `CheckTimesPanel` | 194 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudConnectionsPanel.tsx` | `Fix` | 30 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudConnectionsPanel.tsx` | `ModelRow` | 40 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudConnectionsPanel.tsx` | `AdsRow` | 61 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudConnectionsPanel.tsx` | `CloudConnectionsPanel` | 87 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeyField.tsx` | `GetKeyLink` | 42 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeyField.tsx` | `CloudKeyField` | 113 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeyRow.tsx` | `ProviderTile` | 29 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeyRow.tsx` | `CloudKeyRow` | 94 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeysNotice.tsx` | `AddKey` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeysNotice.tsx` | `AskOwner` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeysNotice.tsx` | `CloudKeysNotice` | 59 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudKeysPanels.tsx` | `CloudKeysPanels` | 77 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudModelChoice.tsx` | `CloudModelChoice` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/CloudSettingsView.tsx` | `CloudSettingsView` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/DeleteWorkspaceDialog.tsx` | `Part` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/DeleteWorkspaceDialog.tsx` | `DeleteWorkspaceDialog` | 51 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/MemberNote.tsx` | `MemberNote` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/MembersPanel.tsx` | `NewLink` | 28 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/MembersPanel.tsx` | `MembersPanel` | 63 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/OwnRows.tsx` | `OwnModel` | 141 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/OwnRows.tsx` | `OwnZernioRow` | 245 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/OwnRows.tsx` | `ZernioState` | 253 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/OwnRows.tsx` | `ZernioWays` | 278 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/page.tsx` | `SettingsPage` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/Problem.tsx` | `Problem` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/RulesStayOn.tsx` | `RulesStayOn` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/SettingsPanel.tsx` | `SettingsPanel` | 5 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/SettingsView.tsx` | `SettingsView` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/WorkspaceExitPanel.tsx` | `ExportState` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/WorkspaceExitPanel.tsx` | `WorkspaceExitPanel` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `ZernioConnectNotice` | 116 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `ReadOnlyKept` | 153 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `AllowChanges` | 218 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `ZernioWorkspaceRow` | 238 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `OwnersLoginGoes` | 290 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioLoginField.tsx` | `ZernioLoginField` | 356 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioRow.tsx` | `AdsRight` | 46 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/settings/ZernioRow.tsx` | `ZernioRow` | 108 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/AdAccountPicker.tsx` | `ListMessage` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/AdAccountPicker.tsx` | `AdAccountPicker` | 41 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/AppNotices.tsx` | `AppNotices` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/BrainStep.tsx` | `RunState` | 71 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/BrainStep.tsx` | `ChoiceToggle` | 317 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/BrainStep.tsx` | `ImportChoice` | 345 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/BrainStep.tsx` | `WebsiteChoice` | 414 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/BrainStep.tsx` | `BrainStep` | 487 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CloudSteps.tsx` | `Waiting` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CloudSteps.tsx` | `Outside` | 48 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CloudSteps.tsx` | `ZernioKeyHowTo` | 65 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CloudSteps.tsx` | `CloudZernioKey` | 88 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CloudSteps.tsx` | `CheckAgain` | 108 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/CompanyName.tsx` | `CompanyName` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/ConnectAds.tsx` | `ConnectAds` | 52 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/ConnectionRow.tsx` | `ConnectionRow` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/Connections.tsx` | `CodexRow` | 46 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/Connections.tsx` | `ClaudeCodeRow` | 65 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/Connections.tsx` | `Connections` | 88 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/EarlierData.tsx` | `FreshConfirm` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/EarlierData.tsx` | `EarlierData` | 81 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/EarlierData.tsx` | `EarlierDataOverApp` | 167 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/LoginReturnStatus.tsx` | `LoginReturnStatus` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/MemberSetup.tsx` | `MemberSetup` | 28 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/MemberSetup.tsx` | `OwnerFirst` | 46 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/MemberSetup.tsx` | `MemberStatus` | 61 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/page.tsx` | `SetupRoute` | 28 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupNotice.tsx` | `SetupBanner` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupNotice.tsx` | `SetupBadge` | 69 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupNotice.tsx` | `AccountsBadge` | 75 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupPage.tsx` | `SetupPage` | 31 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupStep.tsx` | `SetupStep` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupStory.tsx` | `NextRunsList` | 51 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupStory.tsx` | `Rows` | 66 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/SetupStory.tsx` | `SetupStory` | 105 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/StoryAction.tsx` | `StoryAction` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/StoryStep.tsx` | `StoryStep` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/TeamIsHere.tsx` | `TeamIsHere` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/your-data/page.tsx` | `YourDataPage` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/your-data/YourData.tsx` | `YourData` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/ZernioKey.tsx` | `ZernioKeyForm` | 97 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/ZernioKey.tsx` | `ZernioKey` | 164 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/setup/ZernioReturn.tsx` | `ZernioReturn` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/SeverityLegend.tsx` | `SeverityLegend` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/SpendByCampaign.tsx` | `SpendByCampaign` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `FeedFilters` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `CardFooter` | 71 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `Body` | 147 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `Assessment` | 186 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `ActionList` | 213 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `Details` | 231 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `FeedItemCard` | 259 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `UsefulnessLine` | 358 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/StreamList.tsx` | `StreamList` | 366 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/tone.tsx` | `Dot` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/tone.tsx` | `Tag` | 30 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/unwatched.tsx` | `ReadsOnly` | 77 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/updates/UpdateNotice.tsx` | `Command` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/updates/UpdateNotice.tsx` | `UpdateNotice` | 53 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/updates/UpdateNotice.tsx` | `UpdateButton` | 76 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/updates/UpdateSwitch.tsx` | `UpdateSwitch` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/(app)/Widget.tsx` | `Widget` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/admin/page.tsx` | `Section` | 45 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/admin/page.tsx` | `CapsForm` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/admin/page.tsx` | `AdminPage` | 94 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/admin/People.tsx` | `People` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/admin/ServiceStopPanel.tsx` | `ServiceStopPanel` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/delete-workspace/FinishDelete.tsx` | `FinishDelete` | 14 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/delete-workspace/page.tsx` | `DeleteWorkspacePage` | 16 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/error.tsx` | `RootError` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/global-error.tsx` | `GlobalError` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/join/JoinChoice.tsx` | `JoinChoice` | 51 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/join/JoinChoice.tsx` | `InTheWay` | 165 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/join/page.tsx` | `JoinPage` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/layout.tsx` | `RootLayout` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/login/page.tsx` | `LandingPage` | 48 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/not-found.tsx` | `RootNotFound` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/waitlist/page.tsx` | `WaitlistPage` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/app/workspace-deleted/page.tsx` | `WorkspaceDeletedPage` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/admin-ui/ChartCard.tsx` | `ChartCard` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/admin-ui/InfoTip.tsx` | `InfoTip` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `Text` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `Value` | 45 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `List` | 81 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `Keywords` | 114 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `FieldValue` | 137 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/changes/ChangeFieldList.tsx` | `ChangeFieldList` | 147 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `LengthCount` | 44 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `PinBadge` | 60 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `Line` | 90 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `Group` | 131 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `PartialNote` | 192 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `SearchAdPreview` | 201 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `FeedMedia` | 236 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `FeedAdPreview` | 258 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `AdPreview` | 289 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopy.tsx` | `AdCopy` | 300 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ads/copy/AdCopyBlock.tsx` | `AdCopyBlock` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/dashboard/PageHeader.tsx` | `PageHeader` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/MatchBar.tsx` | `MatchBar` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleConditions.tsx` | `Row` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleConditions.tsx` | `Divider` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleConditions.tsx` | `Group` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleConditions.tsx` | `RuleConditions` | 62 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleDiagram.tsx` | `StepCard` | 53 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/rule-diagram/RuleDiagram.tsx` | `RuleDiagram` | 130 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AgentLogo.tsx` | `AgentLogo` | 6 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AgentLogo.tsx` | `ProviderLogo` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AgentLogo.tsx` | `ClaudeLogo` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppProviders.tsx` | `AppProviders` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppShell.tsx` | `CloseMobileNavOnMove` | 47 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppShell.tsx` | `NavLink` | 54 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/AppShell.tsx` | `AppShell` | 67 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/CatIcon.tsx` | `CatIcon` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/CloudSignIn.tsx` | `GoogleMark` | 61 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/CloudSignIn.tsx` | `CloudSignIn` | 128 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/CornerBadge.tsx` | `CornerBadge` | 4 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/LiveCat.tsx` | `LiveCat` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/LocalSignIn.tsx` | `LocalSignIn` | 20 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/LocalSignInForm.tsx` | `LocalSignInForm` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/MadisonMark.tsx` | `CatMark` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/MadisonMark.tsx` | `BrandArt` | 24 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/MadisonMark.tsx` | `MadisonLogo` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/MadisonMark.tsx` | `PoweredByZernio` | 44 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/NoticeBar.tsx` | `NoticeBar` | 27 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/PageOpened.tsx` | `PageOpened` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ProblemPage.tsx` | `BrokenPage` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ProblemPage.tsx` | `MissingPage` | 40 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/SetupFrame.tsx` | `SetupFrame` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/SignInButton.tsx` | `SignInButton` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/SignInFrame.tsx` | `SignInFrame` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/SupportChat.tsx` | `SupportChatProvider` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ThemeMenuRow.tsx` | `ThemeMenuRow` | 44 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ThemeProvider.tsx` | `ThemeProvider` | 7 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/TopBar.tsx` | `Breadcrumb` | 19 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/TopBar.tsx` | `TopBarFrame` | 80 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/UserMenu.tsx` | `UserAvatar` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/UserMenu.tsx` | `UserMenu` | 67 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ZernioButton.tsx` | `ZernioButton` | 10 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ZernioLogo.tsx` | `ZernioLogo` | 14 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/shell/ZernioLogo.tsx` | `ZernioMark` | 25 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/badge.tsx` | `Badge` | 80 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/callout.tsx` | `Callout` | 40 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/callout.tsx` | `RetryCallout` | 63 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/callout.tsx` | `ReloadCallout` | 72 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/checkbox.tsx` | `CheckboxIndicator` | 12 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/collapsible.tsx` | `CollapsibleContent` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/confirm-context.tsx` | `ConfirmHost` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/confirm-dialog.tsx` | `ConfirmDialog` | 44 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/confirm-dialog.tsx` | `ConfirmProvider` | 138 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/CopyIdChip.tsx` | `CopyIdChip` | 50 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/count.tsx` | `Count` | 24 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/DataTable.tsx` | `InView` | 79 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/DataTable.tsx` | `BulkActionBar` | 212 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-picker.tsx` | `PickerTrigger` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-picker.tsx` | `PickerFooter` | 40 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-picker.tsx` | `DatePicker` | 54 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-range-picker.tsx` | `DateRangePicker` | 45 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/date-time-picker.tsx` | `DateTimePicker` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `ActionButton` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `ActionControl` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `DetailMedia` | 75 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `DetailHeader` | 101 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `HeaderPlaceholder` | 135 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `DetailFooter` | 150 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `SectionBody` | 178 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view-parts.tsx` | `DetailSections` | 197 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view.tsx` | `DetailTabs` | 47 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/detail-view.tsx` | `DetailBody` | 57 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/disabled-reason.tsx` | `DisabledReason` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/dismiss-lock.tsx` | `DismissLockProvider` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/dismiss-lock.tsx` | `DismissLock` | 42 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-header.tsx` | `DrawerIconTile` | 9 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-header.tsx` | `DrawerHeader` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-shell.tsx` | `DrawerShell` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-shell.tsx` | `DrawerBody` | 90 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-shell.tsx` | `DrawerFooter` | 120 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-step-host.tsx` | `DrawerStepLayer` | 94 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-step.tsx` | `DrawerStepPortal` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-step.tsx` | `StepTitle` | 82 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/drawer-swap.tsx` | `SwapIn` | 13 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-illustration/empty-illustration.tsx` | `EmptyIllustration` | 21 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `EmptyStateButton` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `EmptyStateActions` | 68 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `IllustratedEmptyState` | 80 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `EmptyState` | 93 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `EmptyStateBody` | 102 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/empty-state.tsx` | `ErrorState` | 150 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `IconTileFrame` | 66 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `EntityLabel` | 86 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `DeepSeekGlyph` | 106 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `MistralGlyph` | 115 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `GrokGlyph` | 124 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `AiAssistantIcon` | 215 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `AiAssistantTile` | 230 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `NextjsTile` | 253 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `AiAssistantLabel` | 262 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `ReferrerIcon` | 352 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `ReferrerTile` | 372 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `BrowserIcon` | 455 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `BrowserLabel` | 473 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `DeviceIcon` | 488 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/entity-icons.tsx` | `DeviceLabel` | 509 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/field-row.tsx` | `FieldRow` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/field-row.tsx` | `FieldGroup` | 68 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-dropdown.tsx` | `OptionIcon` | 122 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-dropdown.tsx` | `OptionActions` | 155 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-dropdown.tsx` | `SelectAllRow` | 216 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FilterPanel` | 22 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FilterMenu` | 50 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `PanelFrame` | 99 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `PanelTitle` | 108 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `PageRow` | 124 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FacetList` | 151 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FacetBox` | 184 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FilterRow` | 201 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FilterRowAction` | 225 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/filter-panel.tsx` | `FilterToggle` | 236 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/fit-chips.tsx` | `OutlineMore` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/fit-chips.tsx` | `FitChips` | 49 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/flag-tile.tsx` | `FlagTile` | 17 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-fields.tsx` | `RequiredMark` | 37 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-fields.tsx` | `RequiredOrOptional` | 43 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-fields.tsx` | `FieldMessages` | 48 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view-fields.tsx` | `LengthCounter` | 216 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view.tsx` | `FormSurface` | 78 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/form-view.tsx` | `SavingLock` | 128 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-grid.tsx` | `ViewSwitch` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-grid.tsx` | `OpenableCard` | 34 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-parts.tsx` | `HeaderButton` | 23 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-parts.tsx` | `HeaderActions` | 65 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/list-view-parts.tsx` | `RowActionsMenu` | 95 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/month-grid.tsx` | `ArrowButtons` | 50 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/month-grid.tsx` | `YearList` | 79 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/month-grid.tsx` | `MonthList` | 110 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/month-grid.tsx` | `MonthGrid` | 159 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/option-with-description.tsx` | `OptionWithDescription` | 4 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/pagination.tsx` | `Pagination` | 35 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/portal-container.tsx` | `PortalScope` | 33 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/range-calendar.tsx` | `RangeCalendar` | 20 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/recipe-overrides.tsx` | `RecipeOverridesProvider` | 29 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/resize-handle.tsx` | `ResizeHandle` | 101 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/responsive-label.tsx` | `ResponsiveLabel` | 5 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/saved-mark.tsx` | `SavedMark` | 4 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/search-input.tsx` | `ClearButton` | 92 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/section-header.tsx` | `SectionHeader` | 11 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/section.tsx` | `SectionTitle` | 39 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/section.tsx` | `Section` | 56 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/select.tsx` | `Select` | 113 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/select.tsx` | `SearchableList` | 217 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/select.tsx` | `SelectField` | 331 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/sheet-back-button.tsx` | `SheetBackButton` | 8 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/sidebar.tsx` | `MobileSidebarDrawer` | 228 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `Skeleton` | 3 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonHeader` | 20 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonTable` | 42 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonFilterBar` | 66 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonCardGrid` | 82 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonList` | 104 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/skeleton.tsx` | `SkeletonStats` | 132 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/sonner.tsx` | `Toaster` | 15 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/spinner.tsx` | `Spinner` | 36 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/stat-tile.tsx` | `Delta` | 46 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/stat-tile.tsx` | `StatTile` | 57 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/stat-tile.tsx` | `StatGrid` | 96 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/status-dot.tsx` | `StatusDot` | 20 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/status-pill.tsx` | `StatusPill` | 107 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/sub-nav.tsx` | `SubNavCount` | 186 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/time-picker.tsx` | `TimePicker` | 59 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/tooltip.tsx` | `Tooltip` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/wait-status.tsx` | `WaitStatus` | 26 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/wait-status.tsx` | `ContactSupport` | 55 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/components/ui/wait-status.tsx` | `WaitProblem` | 85 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/libs/platform-icons.tsx` | `PlatformIcon` | 889 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/libs/platform-icons.tsx` | `ArrowIcon` | 1086 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/libs/platform-icons.tsx` | `AccountAvatar` | 1125 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/libs/platform-icons.tsx` | `PlatformTile` | 1193 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
| Madison | `madison-main/madison-main/apps/web/libs/platform-icons.tsx` | `PlatformMark` | 1213 | MP-058 | Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura |
