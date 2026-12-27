# imobOS — plano mestre de implementação

Versão: MP-1.1-pt-BR / 26/12/2026. **Proposta para aprovação de Rica. Este documento não autoriza execução.**

## Finalidade e aprovação

Este plano estabelece o trabalho completo antes de alterar os aplicativos. Consolida o repositório oficial, a fundação existente do Design System e os resultados da Fase 001. Preserva os aplicativos em funcionamento e reutiliza o Design System existente.

A aprovação aceita o escopo e suas tarefas numeradas. Cada tarefa só começa depois de autorização específica de Rica e da aprovação de suas dependências. Durante a preparação não houve alteração de código-fonte, instalação, migração, movimentação de pastas originais, mudança de DNS ou publicação no GitHub.

## Idioma principal

O idioma principal do imobOS é **português do Brasil (`pt-BR`)**: interface, navegação, mensagens, documentação e revisão do planejamento. Os adaptadores visuais e o Core deverão atender esse requisito em suas tarefas já previstas; isso não autoriza editar os aplicativos nesta etapa. Identificadores, caminhos, nomes de APIs, variáveis, comandos e citações de fontes mantêm sua grafia original. Outros idiomas ficam como evolução opcional. Moeda, fuso e formatos operacionais continuam sujeitos às configurações e regras de cada aplicativo; o idioma não altera dados nem regras de negócio.

## Fontes e precedência

| Fonte | Identidade e função |
|---|---|
| Pedido atual de Rica | Inclui Zernio/Meta Lead Ads no escopo obrigatório do KLEAD; preserva todas as funcionalidades listadas e define as cinco categorias de navegação |
| Esclarecimentos anteriores | Grafia imobOS; origem do Studio confirmada; um domínio raiz com subdomínios; VPS/Docker Swarm; mesma imagem PostgreSQL e dados independentes |
| Repositório oficial | [Suite-ImobOS, revisão 49ead060c65d8682716732fd8cf2407927d6c9c5](https://github.com/ricardosoli777/Suite-ImobOS/tree/49ead060c65d8682716732fd8cf2407927d6c9c5): 32 objetos recuperados e verificados, incluindo 29 documentos Markdown, tokens, banner e regras de exclusão |
| Design System existente | packages/design-system/tokens.json v0.2, objeto 9c857a1c5921f6c9cc8374c93fc55fd74fa1ebab; docs/design-system.md |
| Auditoria local | [Sete relatórios da Fase 001](../fase-001/README.md), hashes originais e catálogos de dependências, serviços, ambiente, rotas e testes |
| Verificação de APIs e plataformas | Documentação primária citada em cada capítulo; testes de contas reais, compilação e capacidade continuam pendentes |
| Evidências | [Fonte oficial](_evidence/official-source.json), [telas](_evidence/screens.json), [componentes](_evidence/components.json), [verificação](_evidence/verification.json) |

As instruções atuais substituem hipóteses antigas. A revisão r2 havia adiado o Zernio; **o pedido atual torna sua integração obrigatória**, em uma frente separada da remoção de disparos em massa. A origem do Studio está confirmada, mesmo que documentos antigos ainda indiquem o contrário. O destino canônico do Core é apps/core, conforme a estrutura oficial atual, substituindo a proposta local apps/imobos-core.

Os relatórios anteriores preservam o retrato das fontes auditadas. Suas recomendações antigas não prevalecem sobre este plano. As versões locais anteriores estão no [registro de consolidação](_evidence/prior-active-documentation.json) e a versão anterior à tradução no [registro de idioma](_evidence/language-revision-before-pt-BR.json). Nenhuma fonte remota ou visibilidade foi modificada.

## Objetivo submetido à aprovação

- Monorepo modular, mantendo arquivos internos, gerenciadores, dependências, arquivos de travamento e testes de cada aplicativo.
- Uma VPS Linux com Docker Swarm, Traefik e um único domínio registrado. Dashboard na raiz; aplicativos em subdomínios dessa mesma raiz.
- Navegação: **Conteúdo → Anúncios → Automação → CRM → Prospecção**. A execução técnica segue as dependências das tarefas.
- Studio reutiliza os motores existentes, com adaptação para Linux, execução sem interface gráfica, credenciais seguras, tarefas persistentes e acesso autenticado.
- KLEAD remove somente execução e gerenciamento de disparos em massa. Preserva SDR, IA, respostas automáticas, follow-up individual, Evolution Go, inbox, CRM, funil, roleta e histórico. O Zernio entra sem reescrever esses comportamentos.
- PostgreSQL 18.7 é a base comum proposta. Todos os serviços PostgreSQL usam a mesma imagem resolvida por digest. Bancos e usuários separados são obrigatórios. Compatibilidade é um critério bloqueante de homologação.
- Provedor de identidade proposto: Keycloak 26.8.4, um realm e um cliente OIDC confidencial por aplicativo, preservando autorização e sessão locais.
- Tokens oficiais aplicados por adaptadores compatíveis com cada framework. Core, SSO e tema têm tarefas separadas das mudanças de negócio.
- Integrações opcionais entre aplicativos não se tornam pré-requisitos de seu uso normal.
- Instalador único controla descoberta, pré-verificação, plano aprovado, DNS/TLS, dados, aplicativos, identidade, testes, recuperação e atualizações.

## Classificação

| Classe | Significado | Regra de liberação |
|---|---|---|
| M — obrigatória | Necessária para a suíte completa solicitada | Precisa ser homologada; caso contrário a entrega está incompleta |
| O — opcional | Adaptador ou recurso ativado independentemente | Desativado por padrão; não bloqueia a base |
| F — futura | Fora da primeira versão completa | Não pode aparecer como implementação oculta ou dependência obrigatória |
| Preservada | Funcionalidade existente sem nova regra de negócio | Exige verificação de regressão quando afetada |

Uma tarefa obrigatória pode depender de validação externa pendente. Isso bloqueia sua conclusão ou a liberação; não permite reclassificá-la silenciosamente como opcional. Rica pode aprovar uma revisão explícita de escopo.

## Conteúdo da versão completa

Studio, Madison/Ads, DMFlow, KLEAD, Oferta Ativa, Core, login central com autorização por aplicativo, navegação e tokens consistentes, PostgreSQL comum, serviços auxiliares, backups testados, monitoramento e instalador retomável. Uma implantação parcial deve ser identificada como parcial.

O SQLite do Oferta Ativa e do YouTube no Studio permanece sob responsabilidade de seus módulos. Padronizar a imagem PostgreSQL não implica reescrever consultas SQLite. O Studio recebe metadados de projetos e tarefas em PostgreSQL, preservando os motores de arquivos e o armazenamento YouTube. Migrações opcionais de SQLite exigem tarefa própria e evidências de integridade e reversão.

## Etapas e critérios bloqueantes

| Marco | Resultado exigido | Tarefas |
|---|---|---|
| G0 | Rica aprova o plano e autoriza separadamente a primeira tarefa | MP-001 |
| G1 | Origem, direitos, históricos, referências e importação revisados | MP-002–006 |
| G2 | Imagens fixadas, compatibilidade/restauração PostgreSQL comprovadas e infraestrutura básica | MP-007–018 |
| G3 | Contratos OIDC e mapeamento de sessões; nenhum login local inseguro exposto | MP-019–026 |
| G4 | Disparos e Zernio tratados separadamente; adaptação dos cinco aplicativos homologada | MP-027–055; MP-085–090 |
| G5 | Design System existente aplicado, telas aceitas e Core integrado | MP-056–065 |
| G6 | Integrações opcionais decididas separadamente; instalador e recuperação homologados | MP-066–074 |
| G7 | Integração completa, capacidade, segurança, restauração, licenças e evidências de versão | MP-075–080 |

A numeração organiza a revisão e identifica tarefas; não autoriza executá-las em lote. O grafo do [backlog](08-execution-backlog.md) define as dependências.

## Decisões e evidências pendentes

| Item | Proposta ou requisito | Evidência ainda necessária |
|---|---|---|
| PostgreSQL | Imagem comum 18.7 | KLEAD/Evolution 14→18 e DMFlow 16→18; permissões, extensões, restauração e drivers |
| Imagens | Versões existentes preservadas; novos serviços explicitados | Manifestos de registro/plataforma, SBOM, digests e reconstrução na MP-007 |
| Autenticação | Keycloak/OIDC, sessões locais e RBAC | Vínculo de identidade, logout e modo público seguro no Madison/Studio |
| Zernio | Novas integrações em v2; Meta direto preservado | Contratos, acesso real autorizado a páginas/formulários/contas, equivalência, cotas e custos permitidos |
| VPS única | Referência: 8 vCPU, 16 GiB RAM, 160 GiB SSD, amd64 | Carga concorrente representativa; desempenho ainda não medido |
| Repositório público | Um único destino oficial | Direitos de redistribuição e revisão de arquivos/históricos sensíveis |
| Domínio | Uma raiz, Core na raiz e subdomínios | Nome real e autorização DNS fornecidos por Rica; exemplos não são registros |
| Design System | Tokens oficiais v0.2 e componentes existentes | Acessibilidade, adaptação de frameworks e aceitação visual |

## Documentos

1. [01 — matriz de escopo individual](01-scope-matrix.md)
2. [02 — arquitetura](02-architecture.md)
3. [03 — infraestrutura, serviços, dados e operação](03-infrastructure-matrix.md)
4. [04 — Design System, telas e componentes](04-design-system-plan.md)
5. [05 — autenticação centralizada](05-authentication.md)
6. [06 — APIs e entrada de leads](06-api-integrations.md)
7. [07 — especificação do instalador](07-installer-spec.md)
8. [08 — backlog executivo numerado](08-execution-backlog.md)
9. [09 — testes e reversão](09-testing-and-rollback.md)
10. [10 — checklist de liberação](10-release-checklist.md)
11. [Revisão visual](review.html) — leitura integral, filtros de tarefas e proposta de dashboard/navegação.

A interface de revisão não representa métricas reais, login operacional ou implantação em funcionamento.
## Fechamento de ferramentas e decisões posteriores de Rica

Rica autorizou iniciar o fechamento documental e definiu: Gemini/Google AI Studio principal, OpenAI/Anthropic opcionais, catálogo completo consultado por chave ao cadastrá-la, retirada do Resend do DMFlow e Gmail com senha de aplicativo (opção2) para links de acesso. Não há teto dos cinco modelos nem substituição automática de configurações antigas. Custos/cotas Google exigem confirmação; uma chave não garante gratuidade.

A [matriz de ferramentas](03-infrastructure-matrix.md) inclui todos os módulos e as bibliotecas OIDC propostas; o [contrato de IA](06-api-integrations.md) define paginação/compatibilidade e a [autenticação](05-authentication.md) explicita o trabalho do link central. Imagens, direitos, portabilidade e integrações reais continuam sujeitos a homologação.

O backlog passa a90 tarefas:83 obrigatórias,6 opcionais e1 futura. MP-085–090 registram o complemento. IDs anteriores permanecem estáveis; a ordem de execução é topológica, pelas dependências, e não uma simples ordenação numérica. A integração/instalação/liberação inclui essas tarefas antes de ser considerada completa.

Autorização desta etapa: leitura e documentação. “Então comece” iniciou o fechamento de ferramentas proposto na conversa; não foi interpretado como permissão de instalar dependências, editar todos os aplicativos, migrar, contratar ou publicar. Implementação continua por tarefa autorizada.
