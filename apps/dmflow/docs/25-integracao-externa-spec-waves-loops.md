# Integração externa — SPEC e execução

Escopo: publicador externo publica e fornece platformPostId real. DMFlow recebe definição ou template, valida e cria fluxo aprovado e gatilho atomicamente. Publicação não é executada pelo DMFlow.

Requisitos: chave por workspace com hash e revogação; listagem de instâncias; validação prévia; operação idempotente por externalId; conflito para payload diferente; status persistido; retentativa de falhas sem republicação; comentário começa com texto; DM exige keyword; isolamento de recursos.

Wave 1: persistência e autenticação. Loop: implementar → gerar Prisma → compilar → corrigir.
Wave 2: pré-validação, operação atômica e consulta de status. Loop: implementar → testar duplicação/conflito/isolamento/falha → corrigir.
Wave 3: documentação de integração e operação. Loop: exemplos → build/testes → revisão de escopo.

Critérios: segredo somente na emissão; revogação impede acesso; repetição retorna mesmos IDs; falha não deixa fluxo/gatilho parcial; nenhuma publicação ou mensagem real durante validação.

Callbacks: consulta de status é o contrato inicial confiável; callback será extensão posterior. Não há etapa assíncrona no DMFlow nesta versão, pois publicação é concluída externamente antes da chamada.

## Contrato implementado

Painel autenticado (JWT + X-Workspace-Id), OWNER/ADMIN:
- POST /integration-keys {"name":"Meu publicador"}: devolve token uma vez; guarde-o no publicador.
- GET /integration-keys: lista metadados sem segredo.
- DELETE /integration-keys/:id: revoga.

Integração externa usa Authorization: Bearer dmf_...; workspace deriva da chave:
- GET /external/v1/instances
- POST /external/v1/automations/validate: valida antes de publicar; platformPostId pode faltar aqui.
- POST /external/v1/automations: registra e ativa atomicamente; comentário exige platformPostId real.
- GET /external/v1/automations/:externalId: status e IDs.

Exemplo de corpo:
```json
{"externalId":"campanha-2026-001","instagramAccountId":"UUID_DA_INSTANCIA","name":"Entrega do material","type":"comment","platformPostId":"ID_REAL_INSTAGRAM","keyword":"QUERO","definition":{"start":"ola","nodes":[{"id":"ola","type":"message","text":"Responda SIM para receber o material.","next":"fim"},{"id":"fim","type":"end"}]}}
```
Troque definition por templateId para copiar um template do workspace. O token permite apenas os endpoints externos descritos; revogue para desativar o publicador. Não envie a chave LLM ou Zernio.

externalId identifica uma configuração imutável: mesmo conteúdo devolve mesmos IDs, conteúdo diferente retorna409. Falha de configuração fica failed; pode repetir o mesmo corpo depois de corrigir recursos externos. Para mudar o corpo, use outro externalId. Falha inesperada de banco reverte a transação; repetir é seguro. Validação não cria fluxo, gatilho, post ou mensagem. Uma criação válida ativa o gatilho.

Aplicar migration 20261102190000_external_automations antes de subir backend. Chaves emitidas pela API administrativa nesta versão; interface de gerenciamento e callbacks ficam para extensão futura. Não foi feita publicação real de post durante implementação.

## Execução e evidências
Wave1 concluída localmente: models/migration, hash de token, emissão única e revogação, escopo workspace.
Wave2 concluída localmente: instâncias, preflight antes da publicação, transação com lock por workspace/externalId, status failed/completed e replay protegido. Loop corrigiu requisito de platformPostId no preflight e estabilizou hash por ordenação recursiva.
Wave3 concluída localmente: contrato e exemplo acima. Prisma generate, build backend e cinco testes passaram, incluindo replay sem duplicação, conflito de payload e chave revogada via Fastify. Banco/instância/provedor usados por mocks; migration ainda não aplicada a PostgreSQL real. Produção não alterada nesta etapa.

## Validação anterior ao deploy
Prisma generate e build backend aprovados. Suíte completa: 368 testes (DB4, mídia8, backend149, worker110, integração97). Novas rotas cobrem replay, conflito, revogação, ausência de autenticação e instância de outro workspace sem criar fluxo/gatilho. Migration aplicada a clone somente de estrutura do PostgreSQL real; inserts nas duas tabelas passaram; banco QA removido. Migração aditiva: duas tabelas e índices, sem alterações em flows/posts_triggers/contatos existentes.


## Deploy concluído — 2026-11-02
Código beda485 enviado à main, CI e Release aprovados. Backup PostgreSQL verificado em /root/dmflow-backups/pre-external-beda485/database.dump (116884 bytes), com specs de serviços. Migration aplicada por serviço Swarm temporário na rede interna, sucesso confirmado pelo Prisma e serviço removido. Backend sha-beda485 rollout completed, 1/1. Frontend sha-c7df434 e worker sha-2bde28e continuam saudáveis.

Smoke na API real: emissão de chave temporária por OWNER, armazenamento somente hash, consulta de instâncias, preflight de fluxo sem criar automação, bloqueio da chave externa em /flows, rejeição de comentário sem ID real, revogação com401. Chave QA removida ao finalizar; contagens de fluxos e gatilhos preservadas. API interna de readiness funciona; três instâncias conectadas; painel e health HTTP200. Sem publicação de post, ativação de gatilho de teste ou envio de mensagem. Os testes de replay/transação usam banco mockado; migration foi validada em PostgreSQL QA real, e autenticação/preflight/revogação em produção. Não confundir isso com entrega de DM real.

Base da API externa: https://hooks.arkitekt.space/external/v1. Emissão de chaves usa /integration-keys com sessão JWT de OWNER/ADMIN e X-Workspace-Id. Ainda não há tela de gerenciamento de chaves. Para rollback de aplicação, usar backend sha-c7df434; as novas tabelas são aditivas e podem permanecer preservadas.
