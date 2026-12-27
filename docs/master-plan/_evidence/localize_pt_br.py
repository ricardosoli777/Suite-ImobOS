"""Localização documental autorizada por Rica; não importa nem altera aplicativos."""
from pathlib import Path
import json

root = Path(__file__).resolve().parent.parent
repo = root.parents[1]
assert (root/'_evidence/language-revision-before-pt-BR.json').exists()

def documento(nome, texto):
    (root/nome).write_text(texto.strip()+'\n', encoding='utf-8')

documento('00-master-plan.md', '''
# imobOS — plano mestre de implementação

Versão: MP-1.0-pt-BR / 26/12/2026. **Proposta para aprovação de Rica. Este documento não autoriza execução.**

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
| G4 | Disparos e Zernio tratados separadamente; adaptação dos cinco aplicativos homologada | MP-027–055 |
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
''')

documento('03-infrastructure-matrix.md', '''
# Matriz de infraestrutura e operação

Todas as linhas são propostas. Nenhuma imagem foi baixada, serviço de aplicativo iniciado ou dependência instalada. Versões existentes permanecem fixadas. **Nenhum digest foi inventado:** MP-007 resolve cada imagem para plataforma/digest imutável, documenta origem/SBOM e bloqueia a liberação enquanto isso estiver pendente.

## Política de imagens

Base PostgreSQL comum proposta: postgres:18.7-bookworm, com um digest amd64. Atualizar versões principais exige ensaio de restauração lógica/pg_upgrade; nunca apontar PG18 para diretórios PG14/16. Movimentação de dados e clientes precisam de testes compatíveis com as versões. [Atualização PostgreSQL](https://www.postgresql.org/docs/18/upgrading.html)

18.7 é a base selecionada para homologação, sem presumir compatibilidade dos schemas. Revisar recomendações de migração, reindexação e backup de dados18.x anteriores. [Notas18.7](https://www.postgresql.org/docs/18/release-18-7.html)

Manter famílias declaradas: KLEAD Python3.12/Node20; DMFlow Node22; Madison Node24/pnpm12.29; Oferta Ativa Python3.11. Studio/Core usam Node24 no servidor, preservando pacotes dos motores. Atualizações de imagem-base seguem tarefa controlada de compatibilidade/segurança, sem atualização indiscriminada de bibliotecas.

## Contêineres, portas, volumes e versões

| Serviço | Imagem/versão proposta | Réplicas / portas | Persistência | Dependências e responsabilidade |
|---|---|---|---|---|
| Traefik | traefik:v3.5.3 da base KLEAD | 1;80/443 TCP no host | acme_data e configuração dinâmica somente leitura | Swarm e rotas aprovadas; infraestrutura |
| PostgreSQL | postgres:18.7-bookworm; digest único | 1;5432 privada | pg18_data no diretório pai /var/lib/postgresql compatível com PG18 | MP-008/009 homologadas |
| Keycloak | quay.io/keycloak/keycloak:26.8.4 otimizado | 1;8080 aplicação e9000 administração privadas | Banco de identidade, realm e configuração | PG, hostname, TLS e segredos |
| Redis DMFlow | redis:7.4-alpine; família7 a fixar por digest | 1;6379 privada | redis_dmflow_data, AOF habilitado | BullMQ, autenticação e ACL homologados |
| MinIO | Receita DMFlow existente, commit7aac2a2c5b7c882e68c1ce017d8256be2feea27f e checksum original | 1;9000 S3 e9001 administração privadas | minio_data e credenciais por bucket | Receita/licença revisadas; sem alternativa latest |
| Evolution Go | imobos-evolution-go:0.7.3-klead1; fonte80d7c72c0727e091425d10f5654b7ccf07e01abe e três correções existentes | 1;4000 privada | evolution_data/logs e dois bancos PG | Compatibilidade PG18 e restauração de sessões |
| KLEAD backend | imobos/klead-backend:<approved-source-id> | 1;8000 privada | klead_data/media | PG/Evolution; Meta/IA conforme configuração |
| KLEAD frontend | imobos/klead-frontend:<approved-source-id> | 1;3000 privada | Sem estado persistente | Proxy/API e segredo do backend |
| DMFlow backend/frontend/trabalhador | Imagens imobos/dmflow-* separadas, mesma fonte aprovada | 1 cada;4000/3000/trabalhador privado | Banco/Redis/mídia | Registro explícito de migração/seed concluído |
| Madison web/agendador/agente | Fonte0.1.6 reconstruída em imobos/madison-* separados | 1 cada;3000/8788/8787 privadas | Git de empresas, madison_data e cache dos modelos/SDK | PG18/OIDC/redes; aprovação humana preservada |
| Madison inicializador/auxiliar de login | Alvos existentes de imagem e inicialização | Execução única/opcional; portas auxiliares locais | Estado original dos modelos | Auxiliar desktop de provedor nunca vira login público |
| Oferta Ativa backend | Declaração1.0.3 da fonte aprovada | 1;8000 privada | oa_data SQLite/importações | Asterisk/configurações/OIDC |
| Asterisk | andrius/asterisk@sha256:4cfb208f877b45e88115b35140b1edba06e1374e9bce4b6f5e55a84e60254b92 | 1;5060 TCP/UDP e10000–10100 UDP no host;8088 privada | asterisk_config/certs/cdr e AGI | Tronco SIP, NAT/IP público e testes de mídia |
| Studio API | Nova imobos/studio-api:<approved-source-id> | 1;4600 privada | studio_projects/assets/credenciais | OIDC/PG/arquivos autorizados |
| Studio trabalhador | Mesma fonte/motores em alvo restrito separado | 1;concorrência1; sem porta pública | Projetos/mídia, studio_scratch limitado e cache | Navegador sem interface/FFmpeg/ONNX homologados |
| Core | imobos/core:<approved-source-id> | 1;3000 privada | Banco imobos | IdP/contratos dos módulos; sem socket Docker |
| Monitoramento | prom/prometheus:v3.17.0; prom/node-exporter:v1.13.1 | 1 cada;9090/9100 privadas | metrics_data com retenção limitada | Regras aprovadas e montagens mínimas |
| Backup | restic/restic:0.20.0 e ferramentas PG18 em imagem revisada | Tarefa agendada; sem porta pública | Área protegida e snapshots | Montagens necessárias somente leitura; credenciais externas apenas aqui |
| Logs | Rotação Docker local/json-file e logs estruturados | Política do host | Logs limitados por módulo | Omitir segredos/dados pessoais; stack completa opcional |
| Ferramentas opcionais | Grafana, blackbox exporter, socket-proxy | Fora da base obrigatória | Apenas com aprovação e versões fixadas | Sem latest não verificado ou painéis abertos |

Versões verificadas em fontes primárias: [Keycloak26.8.4](https://github.com/keycloak/keycloak/releases/tag/26.8.4), [Prometheus3.17.0](https://github.com/prometheus/prometheus/releases/tag/v3.17.0), [node_exporter1.13.1](https://github.com/prometheus/node_exporter/releases/tag/v1.13.1), [restic0.20.0](https://github.com/restic/restic/releases/tag/v0.20.0). Existir uma versão não comprova imagem baixada, manifesto ou suporte à plataforma; MP-007 verifica esses pontos.

## Bancos, usuários e migração

| Banco | Usuário de aplicação | Responsável pela escrita/migração |
|---|---|---|
| imobos | imobos_app | Somente Core |
| identity | identity_app | Somente Keycloak |
| klead | klead_app | KLEAD; tabelas aditivas de entrada no próprio domínio |
| evolution_go_users | evolution_users_app | Dados Evolution |
| evolution_go_auth | evolution_auth_app | Sessões Evolution |
| dmflow | dmflow_app | Prisma; preservar27 migrações SQL existentes |
| madison | madison_app | Preservar25 migrações SQL Drizzle existentes |
| studio | studio_app | Novos metadados de projetos/tarefas |
| ofertaativa, opcional | ofertaativa_app | Criar somente se aprovada migração SQLite |

Cada usuário recebe CONNECT apenas no próprio banco, permissões locais de schema e sem superusuário/CREATEDB/CREATEROLE. Migração usa acesso separado ou elevação temporária controlada. Segredo de inicialização do cluster nunca entra nos aplicativos/agentes. Limitar pools e reservar conexões de operação.

| Origem | Destino | Verificação bloqueante |
|---|---|---|
| KLEAD PG14 | PG18.7 | psycopg2, DDL/JSON/índices, inicialização, inbox/CRM/follow-up/roleta e contagens restauradas |
| Dois bancos Evolution PG14 | PG18.7 | Schemas, driver, sessões, envio/recebimento e reconexão |
| DMFlow PG16 | PG18.7 | Prisma5.22, migrações, transações, restrições, webhooks e tarefas |
| Madison PG18 | PG18.7 | Drizzle, perfis/RLS/sessões/tarefas e avisos de correções anteriores |
| Keycloak novo | PG18.7 | Inicialização, migração e ciclo de banco suportados |
| Studio novo | PG18.7 | Estados e concessões de tarefas, propriedade, reinício e referências idempotentes |

A matriz do Keycloak inclui PostgreSQL18; isso valida o suporte do fornecedor à versão principal, sem homologar nossa integração. [Matriz de bancos](https://www.keycloak.org/server/db)

Se um módulo obrigatório falhar, interromper sua migração e produzir correção delimitada ou revisão comum aprovada por Rica. Não entregar versões principais diferentes silenciosamente nem mudar regras para forçar aprovação. Preservar volumes antigos, sem downgrade no mesmo volume.

## Swarm, entrada e redes

Um gerenciador; Docker Engine>=28 com correção suportada fixada na MP-007. Compose>=2.26 apenas na homologação local quando necessário. Quando usado o provedor Swarm, deploy.labels declara portas e redes explicitamente. O instalador executa e aguarda migrações; não presume ordenação Compose no Swarm. [Traefik Swarm](https://doc.traefik.io/traefik/reference/install-configuration/providers/swarm/)

Padrão Traefik: provedor de arquivos, evitando API Docker irrestrita na entrada pública. Instalador gera rotas versionadas a partir do manifesto aprovado e monta configuração somente leitura. Provedor Swarm somente com desenho aprovado de acesso restrito à API; docker.sock somente leitura não equivale a autorização da API.

Redes: ingress_core, ingress_studio, ingress_ads, ingress_dm, ingress_crm, ingress_oa, ingress_identity; pg_clients com perfis restritos; dm_private para Redis/mídia; ads_agent sem banco direto; studio_worker; ops/private. Cada trabalhador alcança apenas serviços necessários, preservando saída autorizada aos provedores.

Somente80/443 são portas web públicas gerais. Restringir SSH às origens administrativas. SIP5060 e RTP10000–10100 seguem tronco/navegador, publicação no host e testes de firewall. Não publicar PG5432, Redis6379, MinIO9001, ARI, administração Keycloak, RPC do agente, Prometheus ou Docker. Swarm2377/7946/4789 não fica público no nó único.

Traefik termina TLS, com Host/prioridades exatas preservando webhooks/proxy/callbacks. ACME HTTP-01 padrão; DNS-01 opcional e justificado; emissor de homologação primeiro. Separar WSS e administração Asterisk por rotas permitidas; verificar ICE/STUN/TURN. Proxy HTTP não transporta RTP por si só.

## Configurações e segredos

Nomes existentes no [catálogo de ambiente](../fase-001/environment-catalog.md). Novos nomes propostos sem segredo: SUITE_DOMAIN, INSTALLATION_ID, MODULES_ENABLED, PUBLIC_APP_URLS, POSTGRES_IMAGE, KEYCLOAK_IMAGE, OIDC_ISSUER, OIDC_CLIENT_ID_<MODULE>, TRAEFIK_ENTRYPOINT, ACME_EMAIL, RESOURCE_PROFILE, STUDIO_JOB_CONCURRENCY, BACKUP_RETENTION e METRICS_RETENTION.

Segredos propostos: credenciais por banco, OIDC_CLIENT_SECRET_<MODULE>, ZERNIO_API_KEY, ZERNIO_WEBHOOK_SECRET, CF_DNS_API_TOKEN, BACKUP_REPOSITORY_PASSWORD e chaves locais de sessão/criptografia. São contratos novos, sem valores. Não redefinir chaves KLEAD/Evolution durante adoção.

Usar Swarm secrets ou configuração montada0600 e adaptadores *_FILE onde necessário. Nunca incluir valores em labels, argumentos de compilação, Git, URLs, pacotes de navegador ou planos impressos. Rotação cria versão nova e preserva a anterior durante reversão segura e limitada. [Segredos Docker](https://docs.docker.com/engine/swarm/secrets/)

## Backup, restauração e monitoramento

M: dumps lógicos consistentes por banco com ferramentas PG18; API de backup SQLite ou cópia com escritores parados e WAL tratado; arquivos/metadados coordenados; sessões Evolution; Git de empresas; configuração de modelos/credenciais; IdP; ACME e inventário do instalador. Somente dump de banco é insuficiente.

Política proposta: backup diário completo,14 cópias diárias/8 semanais e ensaio de restauração antes da liberação; cópia externa criptografada em repositório autorizado. Somente cópia local não comprova recuperação após perda da VPS. Backup externo não é hospedagem adicional da aplicação. RPO<=24h e RTO<=4h são metas a medir, não garantias.

Monitorar processos/prontidão, crescimento de recursos/temporários, certificados, idade/falhas de backup, conexões PG, atraso de filas, provedores e eventos pendentes/com falha definitiva. Prometheus inicialmente7 dias/2GiB; logs com rotação. Destino de alertas exige configuração explícita, sem notificações externas durante o planejamento.

## Capacidade e segurança

Referência: Ubuntu24.04 LTS amd64,8vCPU/16GiB/160GiBSSD e20% de disco livre; retenção de mídia define necessidade real. Reservar CPU/RAM de Asterisk/inbox antes da renderização. Studio com concorrência1, temporários limitados, trabalhadores sem root, caminhos permitidos e limites de tempo/recursos. PG2GiB, IdP1GiB, trabalhador Studio2GiB e agente Ads1,5GiB são orçamentos iniciais sem suficiência medida.

Sem contêiner privilegiado de aplicativo, painéis administrativos públicos ou montagens amplas graváveis. Separar credenciais de agente/aprovação; verificar CSRF, limites, autorização no backend e assinaturas. Revisar avisos de segurança, SBOM e assinaturas das imagens na liberação. Achados anteriores continuam bloqueantes até correção delimitada. Uma VPS não oferece redundância física.
''')

documento('05-authentication.md', '''
# Identidade central e acesso independente aos aplicativos

Proposta: Keycloak26.8.4 em auth.<suite-domain>, realm imobos e um cliente OIDC confidencial por módulo. Core é cliente OIDC, sem atuar como provedor ou proxy obrigatório. Autorização continua pertencendo a cada aplicativo. Interface principal de login em pt-BR.

Consumir descoberta OIDC e endpoints padronizados, evitando duplicação manual de URLs. [Interfaces OIDC Keycloak](https://www.keycloak.org/securing-apps/oidc-layers)

## Fluxo de login no navegador

1. Abrir o módulo diretamente no subdomínio. Sem sessão local válida, iniciar Authorization Code com PKCE por biblioteca mantida.
2. Guardar state, nonce e verificador PKCE no servidor ou armazenamento temporário protegido. Redirecionamentos HTTPS exatos, sem curingas.
3. Backend troca o código e valida emissor, público, assinatura/JWKS, validade, nonce e contexto. Cabeçalho enviado pelo navegador não comprova identidade.
4. Vincular emissor+subject a usuário/workspace/instância/agente existente explicitamente autorizado. Não unir contas somente por e-mail não verificado.
5. Criar cookie local ao host, Secure/HttpOnly e SameSite adequado. Sem cookie irrestrito Domain=.suite compartilhado entre aplicativos.
6. Aplicar RBAC e propriedade locais em cada ação do backend. Grupo no IdP não concede acesso automático a instâncias, anúncios ou troncos.
7. Renovar sob política limitada; revogar e auditar. Testar logout central, backchannel e invalidação local; documentar atraso máximo e negar mudanças sensíveis após revogação.

Não armazenar tokens em URLs, logs, metadados públicos, localStorage ou estado da interface. Credenciais de serviço têm escopo próprio e não viram sessões de navegador.

## Clientes e mapeamentos

| Cliente OIDC | Sessão/identidade local | Arquivos e trabalho previsto |
|---|---|---|
| imobos-core | Usuário/sessão e perfis administrativos próprios | Novos apps/core/lib/auth e rotas de callback/sessão |
| imobos-klead | Usuário/instância existentes e semântica klead_token | services/auth_service.py, routers/auth.py, frontend/lib/auth.ts, proxy.ts; adaptador novo delimitado |
| imobos-dmflow | Usuário/workspace e AuthSession/jti | backend/src/routes/auth.ts, lib/auth.ts e Prisma AuthSession; registros novos de transação/vínculo |
| imobos-oa | Agente/admin/gerente e sessão SQLite existentes | backend/auth.py, main.py e models.py; sem promoção automática a superadmin |
| imobos-ads | Modo servidor público explícito ligado a Better Auth/workspace | apps/web/libs/auth/{madison-auth,local-auth,local-request}.ts e novo adaptador |
| imobos-studio | Sessão servidor/proprietário/projeto novos; login YouTube preservado | interface/servidor.mjs, youtube/rotas/cofre e novas abstrações |

Claims propostos: sub/iss como identidade; e-mail verificado como contato; perfis realm/módulo como indicação limitada de associação; permissão exige vínculo local explícito. Sem tabela operacional compartilhada de clientes ou chave primária universal entre aplicativos.

## Transição do login existente

Manter login original até homologar adaptador e regressões. Primeiro administrador vincula identidade existente mediante prova de propriedade; não permitir tomada de conta por coincidência de e-mail. Importação/vínculos idempotentes preservam IDs locais e associações de dados.

KLEAD mantém permissões de SDR/roleta; admin central não vira superadmin SQLite; DMFlow confere workspace. Não publicar Madison desativando Host/origin ou simulando loopback. Studio exige autorização real de arquivos/processos, além de proxy de autenticação.

## Identidades de máquinas e provedores

Adaptadores somente leitura do Core recebem credenciais por módulo/endpoints permitidos, sem acesso a bancos. Webhooks usam assinaturas de provedores, não OIDC interativo. Liveness mínimo fica em redes confiáveis; prontidão detalhada exige credencial operacional.

Consentimento Zernio/Meta/Google/WhatsApp/SIP é separado do login. Entrar no imobOS não conecta anúncios, publica conteúdo nem aprova alteração externa. Credenciais ficam criptografadas no módulo responsável, fora de claims.

## Sessões e indisponibilidade

- Core fora: URLs diretas e sessões válidas continuam funcionando.
- IdP fora: sessões existentes seguem limites de validade/revogação aceitos; novos logins falham claramente.
- Módulo fora: demais módulos e IdP permanecem utilizáveis.
- Recuperação de emergência: administrador local por SSH/VPN/manutenção, habilitado explicitamente e auditado; sem desvio público permanente.
- Logout: sessão local revogada imediatamente; encerrar sessão central pelo fluxo suportado e testar invalidação dos demais módulos.
- Desativação/revogação: demonstrar bloqueio de renovação e operações sensíveis dentro do prazo aprovado; sem prometer invalidação global instantânea antes dos testes.
- Rotação JWKS/relógio: cache e tolerância limitados; não aceitar token impossível de verificar quando descoberta falhar.

## Implantação e recuperação do Keycloak

Banco/perfil identity independentes na imagem PG18.7. Contêiner otimizado de produção, hostname e confiança de proxy explícitos, saúde/métricas em rede privada. Sem banco de desenvolvimento ou start-dev. Backup criptografado inclui realm/clientes/chaves/banco. Console restrito; substituir/remover admin inicial após confirmar administrador permanente. [Contêineres Keycloak](https://www.keycloak.org/server/containers)

Aceite: SSO direto em cada módulo; negar desconhecidos/sem vínculo e acesso cruzado; rejeitar CSRF/replay/state inválido; logout/renovação/revogação/JWKS homologados; APIs/webhooks protegidos no servidor; recuperação sem apagar logins/dados originais.

## Padrões de sessão propostos

Novo fluxo central: token5min; sessão local com30min de inatividade e8h absolutas; operações privilegiadas revalidam autorização em até5min. Desativação/revogação deve bloquear renovação e novas autorizações sensíveis em até5min com conectividade normal. Sem renovação offline indefinida ou desvio de proteção. Login original mantém semântica até homologar sua transição; testar coexistência. São propostas, não configurações atuais verificadas.
''')

documento('01-scope-matrix.md', '''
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
''')

documento('02-architecture.md', '''
# Arquitetura proposta

Proposta para aprovação: uma VPS, um domínio raiz, Docker Swarm e módulos completos e independentes no monorepo oficial. A [matriz de escopo](01-scope-matrix.md) controla mudanças de negócio; a [infraestrutura](03-infrastructure-matrix.md) define serviços. Idioma principal: pt-BR.

## Organização do repositório

```text
Suite-ImobOS/
  apps/{studio,madison,dmflow,klead,oferta-ativa,core}/
  packages/design-system/     # fundação oficial existente; complementar no mesmo pacote
  infrastructure/{swarm,ingress,data,identity,backup,monitoring}/
  installer/
  docs/{fase-001,master-plan}/
  tests/{contracts,integration,installation,restore,security,visual}/
```

Os diretórios apps/* oficiais contêm apenas READMEs de referência. Esses arquivos não substituem READMEs reais dos aplicativos. Importar fontes/históricos aprovados para os destinos mapeados e conciliar a documentação. Manter os monorepos internos de DMFlow/Madison e contextos de compilação. Nenhum gerenciador ou arquivo de travamento único será imposto na raiz.

## Limites de execução

```mermaid
flowchart TD
  U[Usuário] --> T[Traefik :443]
  T --> C[Core na raiz]
  T --> I[Keycloak em auth.raiz]
  T --> S[Studio em studio.raiz]
  T --> A[Madison em ads.raiz]
  T --> D[DMFlow em dm.raiz]
  T --> K[KLEAD em crm.raiz]
  T --> O[Oferta Ativa em oa.raiz]
  S --> SW[Renderização limitada]
  A --> AG[Agente e agendador isolados]
  D --> DW[Trabalhador existente]
  D --> R[Redis DMFlow]
  D --> M[MinIO privado]
  K --> E[Evolution Go preservado]
  O --> PB[Asterisk SIP / RTP]
  PB --> SIP[Operador SIP externo]
  C --> PG[(PG18.7: bancos e perfis isolados)]
  I --> PG
  S --> PG
  A --> PG
  D --> PG
  K --> PG
  E --> PG
  O --> SQ[(SQLite próprio)]
```

Diagrama proposto, sem implantação realizada. Inicialmente um cluster PostgreSQL compartilhado, com bancos lógicos e credenciais separados. Processos PostgreSQL adicionais, se necessários, usam a mesma imagem/digest aprovado. Volumes SQLite do Oferta Ativa e do YouTube Studio permanecem independentes.

## Domínio e rotas

| Host | Rota | Observação |
|---|---|---|
| <suite-domain> | Core | Um domínio registrado para a suíte completa |
| studio.<suite-domain> | API/interface Studio autenticadas | Módulo controla tarefas e downloads |
| ads.<suite-domain> | Madison web | Não expor modo local original |
| dm.<suite-domain> | Frontend; /api para backend | Preservar caminhos reais com reescrita explícita de prefixo |
| crm.<suite-domain> | Frontend/proxy; /webhook e callbacks aprovados ao backend | Regras específicas antes da rota geral da interface |
| oa.<suite-domain> | Backend/interface; /ws para Asterisk WSS | Não expor administração ARI |
| auth.<suite-domain> | Endpoints públicos OIDC | Administração restrita separadamente |
| api.crm / api.dm | Alias de compatibilidade sob a mesma raiz | Somente se testes de callbacks/caminhos exigirem |

O nome real é entrada do instalador. Exemplos falados anteriormente não representam registro ou configuração DNS. Cada módulo usa um subdomínio do mesmo domínio, sem compra de domínio próprio por aplicativo.

## Redes e descoberta

Um nó gerenciador, identificado pela instalação, controla volumes locais. Serviços usam DNS interno, sem URLs públicas fixas para comunicação interna. Redes de entrada por módulo limitam o acesso do Traefik. Clientes PG usam perfis isolados. Dados/Redis/armazenamento DMFlow, agente/callback Madison e trabalhadores Studio têm redes específicas.

Compartilhar cluster/rede não concede acesso a todos os bancos. Restringir pg_hba/origens quando útil, revogar CONNECT amplo e aplicar permissões por banco/schema. Agentes não recebem superusuário, credenciais de aprovação ou segredo mestre de sessão.

Redes overlay que precisam chamar APIs externas mantêm saída testada. Não tornar todas internas e interromper provedores. Redes exclusivas de banco/fila são conectadas apenas aos serviços necessários.

## Independência dos módulos

Core chama APIs autenticadas e restritas de saúde, versão e métricas. Não consulta tabelas dos módulos, extrai dados de páginas, recebe socket Docker ou altera campanhas de anúncios/chamadas. Aplicativos têm entrada direta por subdomínio, permissões e sessões próprias. Keycloak é infraestrutura de identidade; não depende do Core para autenticar módulos.

Não existe sequência obrigatória Studio→Ads→DMFlow→KLEAD→Oferta Ativa. A navegação representa a jornada de produto. Integrações opcionais usam APIs versionadas e associações de contas controladas pelo responsável; uma falha não interrompe o aplicativo de origem.

## Contratos e responsabilidade dos dados

Manifesto proposto: id, nome, ordem, versão, URL pública, saúde/prontidão internas, capacidades, perfis e ativação. São contratos novos a implementar, sem presumir existência atual.

- Core: registro dos módulos, configurações locais e referências de integrações.
- Identidade: usuários/clientes/realm e banco próprio.
- KLEAD/Evolution: banco da aplicação e dois bancos Evolution independentes.
- DMFlow: banco Prisma, filas e bucket de mídia.
- Madison: banco Drizzle, Git de empresas e estado do agente.
- Studio: metadados de projetos/tarefas, arquivos, área temporária, SQLite YouTube e adaptador de credenciais.
- Oferta Ativa: SQLite, importações, configurações/certificados/CDR Asterisk.

Deduplicação global entre aplicativos não é padrão. Identidade canônica de submissão Meta é compartilhada apenas entre as entradas direta e Zernio do KLEAD na mesma associação autorizada.

## Falhas

Core indisponível não bloqueia módulos. Falha do IdP impede novos logins centrais; sessões existentes respeitam limites homologados. Recuperação administrativa é restrita e auditada. Falha PG afeta dados compartilhados e exige monitoramento. Redis indisponível pausa DMFlow sem descartar eventos persistentes. Renderização Studio começa com concorrência1 e limites para preservar RTP e inbox.

Uma VPS tem um único domínio de falha física. Réplicas locais não protegem contra perda da VPS; recuperação exige backups independentes verificados.
''')
