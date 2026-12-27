# Matriz de infraestrutura e operação

A infraestrutura abaixo é proposta para execução. As decisões funcionais confirmadas por Rica aparecem no fechamento de ferramentas. Nenhuma imagem foi baixada, serviço de aplicativo iniciado ou dependência instalada. Versões existentes permanecem fixadas. **Nenhum digest foi inventado:** MP-007 resolve cada imagem para plataforma/digest imutável, documenta origem/SBOM e bloqueia a liberação enquanto isso estiver pendente.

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
## Fechamento das ferramentas por finalidade — MP-1.1

Gemini principal e Gmail com senha de aplicativo são decisões explícitas de Rica. Bibliotecas novas e integrações servidor são propostas técnicas sujeitas a direitos, versão fixa e testes, sem instalação realizada. Os catálogos de dependências existentes permanecem a referência completa; a tabela abaixo define escolhas funcionais, sem atualizar dependências indiscriminadamente.

| ID | Aplicativo | Finalidade | Ferramentas e estratégia | Versão/base | Estado | Tarefas |
|---|---|---|---|---|---|---|
| FT-001 | Todos | Execução | Docker Swarm + Traefik | Docker>=28 a fixar; Traefik3.5.3 | PRESERVAR/ADAPTAR | MP-007/011/012 |
| FT-002 | Todos os serviços PG | Bancos | PostgreSQL, mesma imagem/digest; bancos e perfis próprios | 18.7-bookworm proposto | HOMOLOGAÇÃO PENDENTE | MP-007–010 |
| FT-003 | Identidade | SSO | Keycloak; sessões e autorização locais | 26.8.4 proposto | PROPOSTA TÉCNICA | MP-019–026 |
| FT-004 | KLEAD/Oferta Ativa | Cliente OIDC | Authlib/HTTPX assíncrono com sessões atuais | Authlib1.7.0 proposto | DEPENDÊNCIA NOVA A HOMOLOGAR | MP-019/021/023 |
| FT-005 | DMFlow/Studio | Cliente OIDC | openid-client; adaptar sessão atual | 6.9.1 proposto | DEPENDÊNCIA NOVA A HOMOLOGAR | MP-019/022/025 |
| FT-006 | Madison/Core | Cliente OIDC | Better Auth e Generic OAuth, preservando mecanismo do Madison | 1.7.30 existente no Madison; Core a homologar | REUTILIZAR/ADAPTAR | MP-019/024/062 |
| FT-007 | DMFlow | Filas e mídia | Redis/BullMQ/ioredis + MinIO já existentes | Redis7.4; BullMQ5.81.4; ioredis5.11.1; MinIO fonte fixada | PRESERVAR/ADAPTAR | MP-014/015/038 |
| FT-008 | KLEAD | WhatsApp | Evolution Go e Meta Cloud API existentes | Evolution0.7.3-klead1 e correções originais | PRESERVAR | MP-008/027–035 |
| FT-009 | Oferta Ativa | Telefonia | Asterisk + SIP.js + operador SIP configurável | Imagem Asterisk por digest existente; verificar SIP.js fornecido | PRESERVAR | MP-040–043 |
| FT-010 | Studio | Renderização | FFmpeg/Playwright/three.js; CPU inicial, sem serviço pago obrigatório de geração de mídia | ffmpeg-static5.2.0/Playwright1.48.2/three0.170.0 | PRESERVAR/ADAPTAR LINUX | MP-044–050 |
| FT-011 | Studio | Transcrição e voz | Whisper local/Transformers/ONNX e Supertonic3 existentes | Transformers3.8.1; revisão Supertonic original | PRESERVAR; LICENÇAS E LINUX PENDENTES | MP-002/045/050 |
| FT-012 | IA da suíte | Provedores | Gemini por chave Google AI Studio como principal; OpenAI e Anthropic opcionais; configurações anteriores preservadas | Modelos descobertos pela API de cada chave, sem lista fixa | DECISÃO EXPLÍCITA DE RICA | MP-085/087–090 |
| FT-013 | Madison | Agentes | Gemini CLI principal em novas configurações; Codex e Claude Agent SDK preservados | Gemini CLI0.74.1; Codex0.179.0; Claude Agent SDK0.3.296 do lock | ADAPTAR SELEÇÃO/CATÁLOGO | MP-088 |
| FT-014 | DMFlow/identidade | E-mail de acesso | Gmail SMTP com senha de aplicativo; retirar Resend do alvo DMFlow | Nodemailer existente; smtp.gmail.com465 TLS ou587 STARTTLS | DECISÃO EXPLÍCITA DE RICA: OPÇÃO2 | MP-086/087 |
| FT-015 | Identidade | Link de acesso central | Fluxo de link de uso único no IdP, integrado a OIDC; SMTP é apenas transporte | Candidato sky-cloak/keycloak-magic-link0.3.0; fonte Apache2 declarada | CANDIDATO; REVISÃO/HOMOLOGAÇÃO OBRIGATÓRIAS | MP-002/019/086 |
| FT-016 | KLEAD/DMFlow/Madison | Meta e redes | Zernio; preservar conectores atuais até homologar | v2 para contratos novos, migração existente isolada | SELECIONADO; ACESSO REAL PENDENTE | MP-030–037/055 |
| FT-017 | Todos | E-mail e IA: credenciais | Credenciais próprias por instalação/workspace, separadas por finalidade; Core mantém referências | Swarm secrets/cofre local compatível | SEM CHAVE UNIVERSAL NA DISTRIBUIÇÃO | MP-013/064/085/086 |
| FT-018 | Infraestrutura | Backup | Restic com destino externo S3 compatível fornecido na instalação; SQLite/bancos/arquivos coordenados | Restic0.20.0 proposto | FERRAMENTA ESCOLHIDA; DESTINO PENDENTE | MP-016/078 |
| FT-019 | Infraestrutura | Monitoramento | Prometheus + node-exporter + rotação de logs | 3.17.0/1.13.1 propostos | SELECIONADO PARA HOMOLOGAÇÃO | MP-017/077 |
| FT-020 | Instalador | DNS/SSL | Cloudflare DNS automatizado ou modo manual; Traefik ACME | Adaptadores e digests fixados na implementação | SELECIONADO; DOMÍNIO/VPS PENDENTES | MP-069–074 |
| FT-021 | Core/Oferta Ativa | IA obrigatória | Nenhuma chamada LLM obrigatória para dashboard, login ou telefonia | Não se aplica | PRESERVAR INDEPENDÊNCIA | MP-043/062–065 |

Retirar Resend é mudança futura de código do DMFlow; a presença atual no inventário é fato histórico. Gmail da instalação envia os links; o usuário recebe no e-mail cadastrado, sem exigir que todo destinatário seja Gmail. A senha de aplicativo não é chave AI Studio nem senha comum da Conta Google.

Domínio/VPS, conta remetente, operadores e destino de backup são entradas operacionais do instalador, sem fornecedor obrigatório universal. A instalação continua única, com um domínio raiz e uma VPS. Backup externo não hospeda aplicativos. Tokens e senhas não são incluídos no repositório.

Authlib1.7.0 e openid-client6.9.1 são adições delimitadas para adaptadores OIDC, não substituições de sessões/RBAC. Better Auth1.7.30 é reutilização do Madison, com Core novo a homologar. Imagens/digests e compatibilidade permanecem MP-007/019; as versões propostas não representam pacotes instalados.

Fontes: [Authlib](https://docs.authlib.org/en/v1.7.0/oauth2/client/web/starlette.html), [openid-client](https://github.com/panva/openid-client/releases/tag/v6.9.1), [Better Auth](https://better-auth.com/docs/plugins/generic-oauth), [Restic](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html), [registro estruturado](_evidence/tool-selection.json).
