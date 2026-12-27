# Matriz de escopo por aplicativo

Estado: proposta. M = obrigatória; O = opcional; F = futura. Preservar frameworks e regras de negócio. Caminhos existentes são relativos às raízes auditadas; os destinos correspondem ao monorepo futuro. Idioma principal: português do Brasil (`pt-BR`).

## Origens, destinos e versões

| Módulo | Raiz existente | Destino futuro | Base de versões |
|---|---|---|---|
| Studio | volktra-editor-main | apps/studio | Fonte 3.0.0; Node >=22.13 para YouTube; Playwright1.48.2/three0.170/Transformers3.8.1/ffmpeg-static5.2 |
| Madison | madison-main/madison-main | apps/madison | Declaração0.1.6; Node24/pnpm12.29; Next16.5.1/React19.3.1 |
| DMFlow | DmFlow-main/DmFlow-main | apps/dmflow | Node22; Next15.5.28/React18.3.1/Fastify5.12.8/Prisma5.22 |
| KLEAD | KLEAD-main/KLEAD-main | apps/klead | Python3.12/FastAPI0.139.2; Next16.2.10/React19.2.4 |
| Oferta Ativa | ofertaativa-main/ofertaativa-main | apps/oferta-ativa | Python3.11/FastAPI0.111; HTML/JS/SIP.js; SQLite |
| Core | Sem código funcional | apps/core | Proposta Node24/Next16.2.10/React19.2.4/TS5.9.3, reutilizando família local conhecida |
| Design System | Fundação oficial v0.2 | packages/design-system | Reutilizar tokens.json, avisos e especificação; exportar adaptadores na mesma fundação |

Declarações e arquivos de travamento são evidências de inventário, não pacotes recém-homologados. Referências imutáveis dos aplicativos dependem da recuperação das fontes.

## Dimensões obrigatórias

| Dimensão | Studio | Madison | DMFlow | KLEAD | Oferta Ativa | Core |
|---|---|---|---|---|---|---|
| Funcionalidades atuais | Edição/renderização/carrosséis/voz/mídia/YouTube | Anúncios/chat/relatórios/regras/brain | Fluxos/comentários/DM/inbox/tags/mídia | SDR/IA/roleta/respostas/CRM/inbox/funil/histórico/WhatsApp/disparos | Discador/campanhas/agentes/chamadas/transferência/relatórios | Nenhuma |
| Preservar | Motores funcionais e dados | Análise e aprovação humana antes de alterar anúncios | Semântica de gatilhos, fluxos, tarefas e históricos | Todo comportamento sem disparo em massa | Discagem, pontes, campanhas, limites, métricas e perfis | Não se aplica |
| Remover M | Exposição pública do iniciador desktop e administração de processos; marca original apenas na nova interface, preservando avisos | Exposição do modo local inseguro; manter modo original privado para recuperação | Entrada duplicada da suíte, preservando automações | Somente início/repetição/filas/interface de disparos em massa; histórico permanece | Entrada duplicada da suíte, preservando campanhas telefônicas | Não se aplica |
| Adicionar M | Empacotamento servidor, autenticação, credenciais seguras, tarefas persistentes e metadados PG | Modo servidor OIDC explícito e adaptador de saúde para Core | Adaptador OIDC/sessão e composição/saúde da suíte | Zernio/Meta Ads/formulários com entrada idempotente; OIDC/tema/infra em tarefas próprias | OIDC para perfis existentes, entrada WSS e saúde | Dashboard, manifesto de módulos, SSO, diagnóstico e referências de conexões |
| Infraestrutura M | Node24/navegador sem interface/FFmpeg, trabalhador limitado e acesso privado a arquivos | Isolamento de web/agendador/agente preservado no Swarm | Reutilizar frontend/API/trabalhador/Redis/MinIO no Swarm | Backend com uma réplica; Evolution Go corrigido preservado | Asterisk com SIP/RTP no host e backend | Contêiner e banco próprios; sem docker.sock |
| Frontend M | Nome Studio e telas estáticas existentes; tokens/navegação | Next existente, tokens e entrada SSO | Next15/React18 preservados; tokens/navegação | Remoção apenas da interface de disparos; tokens/SSO separados | HTML/JS/SIP.js preservados; tema e entrada de login | Nova interface em pt-BR, ordem oficial e sem indicadores inventados |
| Backend M | Requisições autenticadas, tarefas/caminhos controlados e abstração de credenciais | Autenticação servidor explícita, sem enfraquecer proteções locais | Associar identidade ao workspace; preservar conector | Roteador/serviço/persistência Zernio separados; política atual preservada | Associar identidade ao agente/perfil; preservar APIs de chamadas | APIs autenticadas e estado com horário de observação |
| Banco M | Metadados de projetos/tarefas em PG18.7; arquivos e SQLite YouTube preservados | Schema/Drizzle existentes na imagem comum | Schema/Prisma existentes na imagem comum | Compatibilidade PG e tabelas aditivas de entrada; sem reescrever CRM | SQLite com persistência e backup | Banco imobos independente |
| Autenticação M | OIDC/sessão servidor/autorização por proprietário | OIDC servidor preservando Better Auth e aprovações | OIDC para AuthSession/JWT e RBAC existentes | OIDC para sessão/usuário/instância existentes | OIDC para sessão/agente/admin existentes | Cliente/sessão OIDC e política administrativa próprios |
| Design System M | Variáveis CSS locais para telas e editores | Alias dos tokens semânticos e de produto existentes | Alias HSL/Tailwind3 | Alias wz/Tailwind4 e substituição gradual de valores fixos | Alias para estilos e primitivas HTML | Exportações canônicas existentes |
| APIs M | Exportação/tarefas/estado autenticados | Zernio existente; saúde/versão | Zernio existente; saúde/versão | Nova entrada Zernio; Meta/Evolution atuais preservados | ARI/SIP existentes; saúde/versão | Saúde/versão de todos; métricas de negócio apenas com adaptador real |
| Risco principal | Dependências desktop, comandos/arquivos, credenciais e recursos | Segurança pública e escalada do agente | Duplicação de eventos/tarefas e URLs públicas | Código compartilhado de envio/SDR e duplicidade de leads/contatos | NAT/RTP/áudio e propriedade do SQLite | Indicadores incorretos e privilégios excessivos |

Retirar uma superfície desktop da exposição pública significa usar uma alternativa servidor revisada, sem excluir código/histórico original nem ocultar limitações. Recursos que exigem dispositivo local precisam de fluxo cliente suportado.

## Studio — MP-044–050 e MP-056/057

**M:** preservar renderizações e separar requisições web, dados e trabalhadores. Caminhos absolutos ficam privados; downloads usam identificadores autorizados. Estado de tarefas persistente e recuperável. Metadados em PostgreSQL18.7; projetos/mídia em arquivos com IDs de conteúdo. Preservar SQLite YouTube. Substituir a dependência Windows DPAPI por adaptador de cofre servidor. Nome público Studio, com atribuições e licenças mantidas.

**O:** publicar conteúdo final com aprovação explícita via Zernio (MP-068), buckets por espaço de trabalho quando necessário e GPU após validação CPU. **F:** renderização em múltiplas VPS, SaaS distribuído e reescrita do framework.

Arquivos: interface/servidor.mjs; interface/publico/index.html, tema.css, programa.css, editor.css e módulos JS; interface/youtube/cofre.mjs, armazem.mjs, rotas.mjs; interface/ias.mjs, edicao-claude.mjs; motor/dependencias.mjs, animado.mjs, editar.mjs, transcrever.mjs, carrossel.mjs. Novos: Dockerfile, adaptador Swarm e módulos de autenticação, tarefas, armazenamento e credenciais, com localização definida na MP-044. Empacotamento não altera receitas de mídia.

Aceite: comparar exportações de edição, carrossel e animação usando materiais autorizados; quadros, texto, áudio e propriedades equivalentes; nenhuma publicação inesperada ou acesso entre usuários; recuperação de tarefas dentro dos recursos aprovados.

## Madison — MP-051–055

**M:** preservar análise/revisão de anúncios, APIs de leitura, relatórios, chat, brain e agendador. Manter aprovação humana, separação do agente e proibição de autoaprovação. Criar modo servidor OIDC separado do modo local. Compatibilizar PostgreSQL, volumes de estado/empresa e migrações no Swarm. Alterações de marca em serviços distribuídos seguem avisos originais e aprovação.

**O:** agregados comerciais do KLEAD por campanha (MP-066) e Google Ads mediante conexão autorizada. **F:** alterações autônomas de anúncios ou credenciais de clientes compartilhadas.

Arquivos: compose.yaml/build; Dockerfile; apps/web/libs/auth/{local-auth,local-request,madison-auth}.ts; apps/web/app/(app); apps/web/libs/design-system; apps/server/src; apps/scheduler/src; packages/core/db e drizzle; packages/core/madison e zernio-api*. Adaptadores OIDC e métricas serão novos arquivos.

Aceite: acesso público somente no modo autenticado novo; negar chamadas sem autenticação ou fora do perfil; manter aprovação de alterações; agente sem banco da aplicação, segredo mestre de sessão ou Docker; agendador e restauração funcionais.

## DMFlow — MP-036–039

**M:** preservar comentários, DM, gatilhos, fluxos, inbox, contatos, workspaces, rastreamento, mídia e repetições em fila. Manter workspace npm próprio, conector, chaves e roteamento por perfil. Separar migração de API de aplicação de tema. Verificar v2 em tarefa própria antes dos prazos de suporte.

**O:** encaminhamento explícito de leads qualificados ao KLEAD, sujeito à mesma governança opcional; não é requisito dos sete pares iniciais. **F:** novos canais não solicitados.

Arquivos: frontend/app/(dashboard), components, globals.css, tailwind.config.ts, lib/theme.ts; backend/src/{index,env}.ts, lib/auth.ts, routes/{auth,zernio,webhooks,media,metrics,workspace}.ts; worker/src/engine/{executor,job-once,contact-lock,parse-zernio-payload}.ts; packages/db/prisma/schema.prisma e migrations; Dockerfiles e infra/docker-stack.yml.

Aceite: callbacks repetidos produzem uma execução pretendida; tarefas pendentes/em execução sobrevivem a reinício; mídia privada autorizada; magic link preservado até homologar OIDC; repetição de seed/migração não duplica usuários operacionais.

## KLEAD — MP-027–035; OIDC MP-021; visual MP-060

**M:** remover somente disparos em massa, sem retirar transporte individual nem relatórios de campanhas Meta Ads. Preservar filas da roleta, mensagens e histórico. Zernio separado, com associação explícita página/conta/formulário, webhook assinado, identidade da submissão compartilhada entre Meta direto e Zernio e processamento persistente. Manter Meta/Evolution, credenciais, métricas e CAPI até homologar cada capacidade.

SSO, tema, imagem PG e saúde são tarefas obrigatórias de integração, isoladas das regras de negócio. Não autorizam reescrever qualificação, distribuição, respostas, follow-up, preços ou planos.

Arquivos: campaign_service.py, routers/instances.py, main.py, core/state.py; frontend instances/[id]/page.tsx e lib/api.ts; services/plans.py somente para permissões de disparos. Zernio: novos routers/zernio.py e services/zernio_service.py/lead_ingestion_service.py; reaproveitamento pontual de meta_pg_service.py e associações; frontend/settings/meta; migrações apenas aditivas. Verificar regressão em responder_service.py, scheduler.py, assignment_service.py, outbound_routing.py, Evolution/Meta/CAPI e *_pg_service.py existentes.

Aceite: todas as funções preservadas equivalentes à referência; nenhum perfil/interface/API de repetição inicia disparos; formulário vai à instância correta com deduplicação durável e sem efeitos repetidos. Sem telefone ou com associação ambígua, registrar para revisão. A rota de formulário observada cria entrada no inbox com IA pausada; isso não autoriza desativar SDR ou respostas automáticas no restante.

## Oferta Ativa — MP-040–043

**M:** preservar campanhas telefônicas, cadência/concorrência, estado de agentes, ciclo ARI/pontes, relatórios/importações e contato/modelos WhatsApp existentes. Campanhas telefônicas não são os disparos em massa do KLEAD. OIDC associa identidades a perfis locais sem promover todos a agentes/admins. Preservar SQLite, backend com uma réplica e configurações/certificados/CDR Asterisk.

**O:** envio explícito de chamada/oportunidade ao KLEAD (MP-067); SQLite→PostgreSQL somente em tarefa de dados própria. **F:** reconstruir Asterisk ou trocar operador SIP sem requisito.

Arquivos: backend/{main,auth,models,migrations,agents,calls,dialer,router,rtp_monitor,bridge_cleanup}.py; frontend/index.html, atendimento.html, agent.js e estilos; asterisk/{http,rtp,extensions,ari}.conf e pjsip.conf.example; Docker/stack. Preservar SIP.js e avisos de terceiros.

Aceite: WSS autenticado, registro estável, chamada autorizada com áudio bidirecional, transferência, desligamento e limpeza; contagens SQLite, sessões e perfis preservados; chamadas independem do CRM.

## Core — MP-062–065; Design System — MP-056–061

**M Core:** aplicativo novo em apps/core na raiz do domínio; acesso aos módulos na ordem oficial, saúde/versão/estado reais, links, referências de configurações/identidade e diagnóstico auditável. Chaves permanecem nos módulos responsáveis. Core guarda referências, sem distribuir um segredo universal aos trabalhadores. Métricas sem API homologada aparecem como indisponíveis.

**M Design System:** preservar pacote oficial v0.2 e primitivas locais. Acrescentar exportações CSS/adaptadores na mesma fundação e versionar extensões aprovadas. Sem importar componentes React19 em React18 ou impor React a HTML estático. Interface principal em pt-BR.

**O:** análise comercial entre módulos após aprovar definições, origem e consentimento. **F:** Core como controlador irrestrito de implantação ou passagem obrigatória de todos os módulos.

Novos arquivos Core: apps/core/{package.json,app/layout.tsx,app/page.tsx,app/connections/page.tsx,app/settings/page.tsx,app/api/v1/modules/route.ts,lib/auth.ts,lib/module-registry.ts,lib/adapters}. Arquivos e identidades existentes são preservados; novo arquivo de travamento somente em implementação autorizada.

## Aceite universal

Preservar frameworks, arquivos de travamento, dados e regras; acesso direto por subdomínio sem depender do Core; falhas opcionais restritas ao conector; sessões/RBAC, bancos e armazenamento isolados; alterações, testes e reversão rastreáveis por tarefa.

## Origem da configuração Asterisk

A fonte contém `ofertaativa-main/ofertaativa-main/asterisk/pjsip.conf.example`. `pjsip.conf` é gerado em execução por backend/main.py, aproximadamente nas linhas1915/1931. Portanto a MP-041 classifica apps/oferta-ativa/asterisk/pjsip.conf como artefato futuro gerado, privado e nunca publicado com credenciais.
## Complemento explícito de escopo: Gmail e catálogo de IA

A instrução posterior de Rica acrescenta mudanças delimitadas, sem autorizar implementação nesta fase:

| Aplicativo | Mudança obrigatória planejada | Preservação | Arquivos afetados |
|---|---|---|---|
| DMFlow | Retirar Resend, manter Gmail/senha de aplicativo e integrar acesso central; Gemini principal e catálogo completo | Cadastro, tokens de uso único, sessões/jti, workspaces e fluxos | backend/src/lib/email.ts, env.ts, routes/auth.ts, lib/flow-ai-provider.ts; packages/flow-core/src/ai-models.ts; telas de IA/conexões, documentação e testes |
| Madison | Preferência Gemini em novas configurações, catálogo dinâmico para3 provedores | CLI/SDK existentes, conversas, brain, agendador e aprovação humana | packages/core/madison/providers/providers.ts; apps/server/src/model-choice.ts e runtime; configuração/env schema; libs/setup/model-status e telas model-provider |
| KLEAD | Adaptador Gemini e seleção dinâmica em tarefa separada | Instâncias existentes, Groq histórico, prompts e todas as regras SDR/IA/roleta/CRM | services/responder_service.py, main.py, formulários de IA e contrato de catálogo novo |
| Studio | Preferência Gemini/catálogo onde compatível com assistente | Motores/voz/transcrição locais, outros assistentes/projetos e autorização de arquivos | interface/ias.mjs, contas-ia.mjs, código servidor e interface de seleção; sem reescrever motor |
| Core/IdP | Ativação do Gmail, cadastro/link e referências de modelos com escopo | Independência dos módulos e perfis locais | apps/core/connections e setup novos; infrastructure/identity, secrets e instalador |

Não remover Groq, opções de assistentes ou funções não mencionadas. Modelos selecionados em configurações existentes não são substituídos automaticamente. As tarefas MP-085–090 tornam esse complemento rastreável, com testes e reversão próprios.

Mapeamento adicional: [89 arquivos candidatos por referência](_evidence/tool-selection-impact.json), incluindo fontes, instalação, documentação e testes. Uma referência não implica alteração: rotas SDR, persistência e autorização devem ser preservadas e usadas como regressão quando não houver mudança explícita.
