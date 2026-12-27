# Auditoria do DMFlow — 02/11/2026

Status: auditoria concluída; achados não corrigidos nesta etapa.
Código revisado: main / 4dbfe21. Produção: backend beda485, frontend4dbfe21, worker2bde28e.
Fonte: código local, testes, registro npm audit, advisories oficiais, SSH/Prisma somente leitura e Chrome autenticado. Horário operacional: aproximadamente19:33–19:37 BRT.

## Resultado

Operação saudável nesta consulta, com problemas de segurança e robustez pendentes. Nenhum comprometimento foi demonstrado. Aprovação de testes não elimina os achados abaixo. Não foi executado ataque de indisponibilidade ou envio real de mensagem/post.

## Escopo e evidências

- Build de todos os workspaces e lint aprovados; único aviso preexistente: img no sidebar.
- 370 testes de regressão: DB4, mídia8, backend149, worker110, integração99. A execução de integração bloqueada pelo sandbox foi repetida com a permissão necessária e passou.
- Quatro provas adicionais em artifacts/audit/proofs.test.ts confirmam comportamentos atuais indesejados. São provas de auditoria; não representam requisitos desejados nem devem ser usadas como critério de aprovação após as correções.
- npm audit --omit=dev consultado e salvo em artifacts/audit/2026-11-02-npm-audit.json:16 pacotes sinalizados, sendo4critical,5high e7moderate. Não corresponde a16 explorações comprovadas nem a16 falhas de aplicação distintas.
- Versões reais consultadas dentro dos containers; diferem parcialmente da instalação local.
- API, filas, migrações e integridade consultadas sem alteração de dados. Prova de pool usa cliente separado de1conexão e apenas SELECT1, sem carga concorrente nas rotas reais.
- Navegação autenticada nas nove páginas principais, desktop e320x740: sem overflow horizontal geral. Verificação de navegação/limites de layout, não homologação de cada formulário nem auditoria exaustiva de acessibilidade.

## Achados por prioridade

### A1 — Alta: dependências desatualizadas com avisos públicos de segurança

Referências: frontend/package.json (Next14.2.5), backend/package.json, worker/package.json e artefato npm audit.
Produção confirmou Fastify4.29.1, @fastify/jwt8.0.1, fast-jwt4.0.5, Zod3.25.76, Nodemailer6.10.1 e Next14.2.5. Há avisos públicos cujas faixas incluem essas versões. Priorizar atualização compatível dos frameworks/plugins, testes e rollout controlado.

**Aplicabilidade:** não foi comprovado bypass ou RCE no DMFlow. O bypass conhecido de middleware do Next exige uso de middleware de autorização; este projeto protege dados na API Fastify e não tem middleware.ts. Outros avisos dependem de recursos/configurações como Image Optimizer, Server Actions, JWT cache/key resolver e not-found customizado. O classificador critical de um pacote não deve ser convertido automaticamente em uma vulnerabilidade crítica explorável nesta instalação.

**Diferença importante:** proxy-addr2.0.7 está sinalizado localmente; o backend real contém2.0.8. Não afirmar esse aviso específico como pendência daquela imagem. O build não determinístico de A8 explica diferenças transitivas.

Fontes oficiais verificadas: [Next middleware](https://github.com/advisories/GHSA-f82v-jwr5-mffw), [Fastify not-found encapsulado](https://github.com/advisories/GHSA-p68q-wchp-6fh7), [Zod coleções](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Demais IDs/condições estão no JSON do scanner; revisar individualmente antes de escolher versão-alvo.

### A2 — Alta: sessão JWT sem expiração

Referências: backend/src/routes/auth.ts:99; backend/src/index.ts:52; frontend/lib/api.ts (clearSession).
O login assina JWT sem expiresIn; o registro do plugin também não define validade. Prova local com a mesma configuração confirmou ausência de exp. Sair limpa apenas o navegador. Um token obtido por terceiro pode continuar válido enquanto segredo e membership permanecerem válidos.

Correção: validade finita, estratégia de renovação/revogação, tratamento de expiração no painel e política para tokens já emitidos. Não simplesmente trocar JWT_SECRET em produção sem planejar invalidação das sessões e estados OAuth assinados.

### A3 — Alta: envio público de links de login/cadastro sem limitação na aplicação

Referências: backend/src/routes/auth.ts:17–50; backend/src/index.ts.
/auth/magic-link e /auth/register criam tokens e enviam e-mail sem cota por IP/endereço ou intervalo de reenvio no código revisado. Abuso pode consumir capacidade do provedor e banco e enviar mensagens repetidas. As respostas também distinguem e-mails cadastrados.

Não foi enviada sequência de requisições real nem verificada uma política global de limitação no proxy. A ausência confirmada é na aplicação. Correção: limites por IP e destinatário, janela de reenvio e respostas adequadas para erros/cotas, com trustProxy configurado para a topologia real.

### A4 — Média: último proprietário pode rebaixar a própria permissão

Referência: backend/src/routes/workspace.ts:28–42.
PATCH /workspace/members/:id aceita role=ADMIN/MEMBER para o único OWNER, inclusive ele próprio. Prova Fastify com banco mockado retornou200 e MEMBER. O bloqueio de autoexclusão não impede esse caminho. Pode deixar o workspace sem alguém autorizado a administrar proprietários.

Produção: três workspaces e três grupos com OWNER; nenhum workspace sem proprietário detectado. Corrigir guard transacional que preserve ao menos um OWNER, inclusive sob concorrência. Nenhuma permissão real foi modificada na auditoria.

### A5 — Média: validador aprova botão com URL null

Referências: backend/src/lib/flow-validation.ts:4–40 (passthrough), backend/src/lib/flow-service.ts:39–43, worker/src/engine/node-handlers.ts:325–350.
Definição com buttons/options=[{label:"Abrir",url:null}], mensagem e next=end recebe readiness.ready=true. A validação conta URL como ação quando !==undefined, mas o executor filtra ações pelo valor verdadeiro e descarta esse botão. Um fluxo enviado pela API pode ser aprovado e executar sem o botão esperado.

Prova em artifacts/audit/proofs.test.ts. Corrigir schema discriminado/tipado de opções e alinhar seleção de ação entre validação e executor; manter URL vazia como pendência de rascunho, não como fluxo pronto. Não foi criada automação real com esse conteúdo.

### A6 — Média: API externa segura conexão transacional durante consultas pelo pool global

Referência: backend/src/routes/external-automations.ts:76–93 e prepare:52–66.
A transação segura uma conexão/lock, enquanto prepare chama prisma global e HTTP Zernio. Se chamadas paralelas ocuparem o pool com transações, as consultas globais podem ficar esperando conexões que só seriam liberadas ao fim da própria validação. Também mantém locks durante chamadas remotas de até vários timeouts.

Prova controlada: cliente Prisma separado com connection_limit=1/pool_timeout=1; SELECT por tx e depois SELECT pelo cliente global resultouP2024; ambos por tx passaram. Demonstra o padrão, não um incidente já ocorrido no pool padrão da produção. Não houve teste de carga na rota. Nenhuma chave de integração ativa/operação externa foi encontrada nesta consulta.

Correção: separar HTTP/preflight da transação curta, usar tx nas consultas transacionais, revalidar referências necessárias atomicamente e colocar limites de concorrência/lock. Cobrir concorrência com PostgreSQL real; os testes existentes da criação/idempotência usam mocks.

### A7 — Média: tokens em query string podem entrar no log de requisições

Referências: backend/src/index.ts:29; backend/src/routes/auth.ts:48/55; backend/src/routes/zernio.ts:199/209.
Logger redige headers Authorization e X-Flow-AI-Key, mas não a URL inteira/query. Links de login e callback OAuth transportam token/state na query. Prova local com token fictício confirmou que o log padrão mantém esse conteúdo. Nos últimos300 registros consultados de backend/frontend, nenhum token/state foi encontrado; não foi demonstrado vazamento de token real nesta inspeção.

Correção: serializer que registra caminho sem query ou sanitiza parâmetros, política de acesso/retenção de logs e cache/referrer apropriados para autenticação. Não registrar tokens reais em provas ou relatórios.

### A8 — Média: build de containers não reproduz fielmente o lockfile

Referências: backend/Dockerfile:13, worker/Dockerfile:12, frontend/Dockerfile:11.
Dockerfiles copiam package.json dos workspaces e usam npm install sem copiar package-lock.json. Faixas semver podem resolver versões diferentes em cada imagem/build. Diferença já observada em proxy-addr local2.0.7 versus backend2.0.8. Backend/worker também copiam node_modules inteiro do estágio de build, incluindo ferramentas de desenvolvimento.

Correção: copiar lockfile, npm ci, separar dependências de runtime e verificar árvores locais/imagens. Isso torna a correção de vulnerabilidades verificável e reprodutível.

## Estado real de produção

- Backend beda485, frontend4dbfe21 e worker2bde28e: réplicas1/1; containers backend/frontend healthy.
- PostgreSQL, Redis, MinIO ativos1/1. Serviços não publicam portas diretamente pelo Swarm; acesso público do app/API passa pelo proxy. Não é uma auditoria completa das regras de firewall de toda a VPS.
- GET /flows sem sessão401; GET /external/v1/instances sem chave401; POST webhook inválido/sem assinatura401.
- Três instâncias: oricasoares, ramon.imov, kadoshvinilicos; provedor e webhook saudáveis.
- instagram-events:1consumidor, waiting0/active0/delayed0,186completed,4failed de setembro.
- manual-sends:1consumidor, sem pendências/falhas.
- flow-resume:1consumidor, waiting0/active0/delayed0,5completed e1failed de15/setembro. Portanto cinco falhas históricas no total das três filas; a tela de saúde consulta apenas a fila de eventos.
- Últimas24h:35eventos, zero failed/uncertain. Nenhuma execução de fluxo registrada no snapshot final da consulta; não inferir perda de dados comparando snapshots de momentos diferentes enquanto o usuário opera o sistema.
- 26migrações, nenhuma inacabada. Nenhum gatilho ativo apontando para fluxo draft.
- Disco60%,29GB livres; RAM disponível aproximadamente2,4GB, swap5MB; load0,44/0,43/0,45.
- Não foram enviados posts, DMs ou e-mails reais nem modificadas contas, chaves ou permissões na auditoria.

## Proteções encontradas

JWT + membership para APIs internas; segregação por workspace; permissões em ações administrativas; integração externa com hash de chave/revogação/idempotência; webhook HMAC e deduplicação; credenciais cifradas AES-GCM; recursos de mídia por workspace; validação SSRF de webhook com DNS fixado; locks por contato e snapshots de execução; proteção contra reenvio de efeitos incertos. Testes cobrem esses caminhos, com limites de uso de mocks descritos acima.

## Lacunas de cobertura e operação

- Não há emissão/revogação de chave externa pela interface; documentação informa administração via API. Funcionalidade básica disponível, mas onboarding manual.
- Backups manuais antes dos deploys foram verificados em marcos anteriores. Não há agendamento DMFlow no crontab de root consultado; isso não exclui ferramentas externas/systemd. Backup automático externo e restauração integral de banco+MinIO+Redis não foram comprovados nesta auditoria.
- Saúde agregada monitora somente instagram-events; falhas e consumidores das outras filas exigiram consulta adicional.
- Sem chamada LLM paga, gravação real pelo microfone, post/DM/e-mail de homologação ou carga concorrente de produção nesta rodada.
- A navegação nas páginas principais/mobile passou; formulários destrutivos, acessibilidade completa, todos os provedores/modelos e todas as combinações de nós não foram homologados manualmente.

## Ordem recomendada de correção

1. Planejar atualização dos frameworks/plugins vulneráveis com lockfile e imagens reproduzíveis; revisar aplicabilidade de cada advisory.
2. Corrigir expiração/revogação de sessão e limitação dos endpoints de autenticação.
3. Corrigir guard do último OWNER, validação de botões e sanitização dos logs, com regressões direcionadas.
4. Encurtar transação externa e testar idempotência/concorrência/rollback em PostgreSQL real.
5. Expandir painel de saúde às três filas e comprovar rotina de backup externo/restauração; adicionar gerenciamento de chaves no painel.

Nenhuma correção, atualização de pacote ou deploy executado como parte desta auditoria. Somente este relatório e artefatos locais foram criados.
