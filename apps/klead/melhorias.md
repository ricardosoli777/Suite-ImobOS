# Plano de melhorias — Identidade WhatsApp, Meta Ads e captura de leads

Data da análise: 2026-08-09

Status: planejamento. Este documento não autoriza alterações no código, banco,
VPS ou produção. Cada fase precisa de autorização explícita antes da execução.

## 1. Objetivo

Preparar o KLEAD para as identidades atuais e futuras do WhatsApp sem remover
nem substituir os dados existentes:

- telefone e `wa_id`;
- PN JID (`numero@s.whatsapp.net`);
- LID JID (`identificador@lid`);
- BSUID e `parent_user_id` da Meta Cloud API;
- username do WhatsApp;
- `leadgen_id` de formulário;
- `ctwa_clid` de Click-to-WhatsApp;
- email e outros identificadores capturados em formulários.

O resultado esperado é que a mesma pessoa continue em uma única conversa e em
um único card do CRM mesmo quando o WhatsApp alternar entre telefone, LID,
BSUID ou username.

## 2. As mudanças podem quebrar o KLEAD?

Sim, se forem implantadas como uma troca direta da chave atual de conversa ou
se um LID numérico continuar sendo tratado como telefone. Os principais riscos
são:

1. criar conversas e leads duplicados;
2. enviar mensagens para um identificador no formato errado;
3. perder o vínculo entre inbox, CRM, histórico e CAPI;
4. mesclar duas pessoas diferentes por uma heurística fraca;
5. falhar ao recarregar dados antigos depois de um restart;
6. introduzir índices únicos antes de resolver conflitos existentes.

O plano reduz esses riscos com as seguintes regras:

- implementação aditiva: nenhum campo existente será removido;
- telefone continuará funcionando durante toda a migração;
- identidade interna nova será introduzida em paralelo;
- leitura dupla antes de escrita dupla;
- feature flags por instância/provedor;
- backfill auditável e idempotente;
- conflitos ambíguos nunca serão mesclados automaticamente;
- testes de compatibilidade e rollback em cada fase;
- rollout inicial em uma instância de teste;
- deploy somente após autorização separada.

## 3. Diagnóstico atual

### O que o KLEAD já possui

- Graph API v27.0.
- OAuth para Meta Ads, páginas, formulários, WABA e números.
- Captura de Lead Ads por `leadgen_id`, `page_id` e `form_id`.
- Roteamento de formulários por instância.
- Captura e persistência de `ctwa_clid` e `referral`.
- Eventos CRM enviados para a Conversions API.
- BSUID como chave de conversa na Cloud API.
- Campos `bsuid`, `parent_bsuid`, `whatsapp_username` e `phone_available` no CRM.
- Envio Cloud API por `recipient` quando o destinatário é BSUID.
- Testes específicos de BSUID e CTWA.

### Lacunas confirmadas

1. O parser genérico remove o sufixo do JID. Assim,
   `123456789@lid` pode virar `123456789` e ser interpretado como telefone.
2. Os webhooks Evolution GO e Evolution API descartam o tipo original do JID.
3. Não há campos estruturados de LID/PN nem tabela de aliases de identidade.
4. A resolução de conversa ainda é centrada em telefone ou BSUID.
5. Formulários sem telefone são descartados mesmo quando têm email ou
   `leadgen_id`.
6. A Cloud API não processa completamente status, preferências e eventos de
   atualização de identidade/username.
7. O payload CAPI de CTWA usa `action_source=business_messaging`, mas ainda
   precisa ser validado/completado com os atributos específicos de mensageria,
   WABA e dataset.
8. Não existe reconciliação periódica de Lead Ads para recuperar webhooks
   perdidos.

## 4. Modelo de identidade alvo

Criar um identificador interno imutável, por exemplo `contact_id`, e associar
a ele todos os identificadores conhecidos:

```text
contact_id
├── phone
├── whatsapp_pn_jid
├── whatsapp_lid
├── whatsapp_lid_jid
├── meta_bsuid
├── meta_parent_bsuid
├── whatsapp_username
├── email
├── leadgen_id
└── aliases históricos
```

O telefone passa a ser um atributo opcional. Ele não será apagado e continuará
sendo usado quando disponível.

### Estrutura sugerida

Manter em `crm_leads`, de forma aditiva:

- `contact_id`;
- `whatsapp_lid`;
- `whatsapp_pn_jid`;
- `whatsapp_lid_jid`;
- `primary_identity_type`;
- `primary_identity_value`;
- `identity_updated_at`.

Criar `contact_identities`:

- `id` UUID;
- `contact_id` UUID;
- `instancia_id`;
- `provider` (`evolution`, `meta`);
- `identity_type` (`phone`, `pn_jid`, `lid`, `lid_jid`, `bsuid`,
  `parent_bsuid`, `username`, `email`, `leadgen_id`);
- `identity_value`;
- `normalized_value`;
- `is_primary`;
- `verified_at`;
- `first_seen_at`;
- `last_seen_at`;
- `source`;
- `metadata_json`.

Índice único sugerido: instância + provedor + tipo + valor normalizado. Não
criar o índice antes de executar a auditoria de conflitos.

## 5. Ordem de implementação por urgência

## P0.1 — Impedir que `@lid` seja tratado como telefone

Urgência: imediata.

Motivo: é o ponto com maior risco atual de duplicidade, roteamento incorreto e
envio para destino inválido no canal Evolution.

Implementação:

1. Criar um parser tipado de JID que retorne `raw`, `user`, `server`, `type`,
   `device` e `is_phone`.
2. Reconhecer pelo menos `s.whatsapp.net`, `lid` e `g.us`.
3. Proibir a passagem de `@lid` por `normalize_phone`.
4. Preservar o JID original no `source_meta` da conversa.
5. Manter o comportamento atual para números e PN JID.
6. Adicionar logs mascarados para JIDs desconhecidos.

Critérios de aceite:

- `5511999999999@s.whatsapp.net` continua resolvendo para o telefone atual;
- `123456789@lid` permanece LID e nunca vira telefone;
- grupos continuam ignorados;
- payloads Evolution antigos continuam funcionando;
- testes atuais de webhook permanecem verdes.

Rollback: desligar o parser novo por feature flag e voltar ao parser legado,
sem reversão de banco.

## P0.2 — Preservar LID e PN recebidos do Evolution GO

Urgência: imediata, depois do parser.

Implementação:

1. Mapear os campos efetivamente enviados pelo Evolution GO/whatsmeow:
   `Info.Chat`, sender, JID alternativo, PN e LID.
2. Mapear no formato Evolution API os equivalentes como `remoteJid`,
   `remoteJidAlt`, sender PN e sender LID quando presentes.
3. Guardar os identificadores sem alterar a chave de conversa existente.
4. Registrar pares PN ↔ LID conhecidos.
5. Se apenas LID estiver disponível, permitir conversa usando o LID tipado.
6. Não inventar telefone a partir da parte numérica do LID.

Critérios de aceite:

- uma mensagem somente LID chega ao inbox;
- uma mensagem posterior com PN é vinculada ao mesmo contato;
- a ordem inversa PN → LID também funciona;
- mídia e áudio seguem o mesmo resolvedor de identidade;
- envio de resposta usa um destino reconhecido pelo Evolution GO.

## P0.3 — Resolver aliases sem trocar a chave de tudo de uma vez

Urgência: alta.

Implementação:

1. Criar `IdentityResolver` central.
2. Fazer o resolver localizar a conversa por qualquer alias conhecido.
3. Introduzir `contact_id` sem substituir imediatamente as chaves atuais do
   dicionário em memória e do PostgreSQL.
4. Aplicar leitura dupla: chave antiga e aliases novos.
5. Só depois de estabilizar, aplicar escrita dupla.
6. Manter um registro explícito de merge e de origem da decisão.
7. Nunca mesclar automaticamente quando dois contatos existentes possuem
   evidências conflitantes.

Precedência sugerida:

- Evolution: mapeamento LID↔PN confirmado, LID conhecido, PN JID, telefone;
- Cloud API: BSUID, parent BSUID, username conhecido, `wa_id`/telefone;
- Lead Ads: `leadgen_id`, identidade CTWA/BSUID, email e telefone.

Critérios de aceite:

- nenhuma duplicidade nos cenários PN↔LID e telefone↔BSUID;
- histórico, score, pausa da IA e estágio são preservados;
- restart do backend mantém a mesma resolução;
- conflitos ficam pendentes para revisão, sem merge automático.

## P0.4 — Processar webhooks de identidade e status da Cloud API

Urgência: alta, antes da expansão de usernames.

Adicionar suporte a:

- `statuses`: sent, delivered, read e failed;
- códigos e motivos de falha;
- `user_id_update`;
- `business_username_update`;
- `user_preferences`;
- alias antigo → alias novo.

Regras:

- mudança de username não cria um novo contato;
- username não é considerado globalmente único;
- BSUID continua sendo a identidade preferencial da Cloud API;
- opt-out/preferências bloqueiam marketing, mas não apagam o lead;
- status aceito pela API não equivale a mensagem entregue.

Critérios de aceite:

- o inbox mostra entrega/leitura/falha;
- campanhas contam entrega real quando disponível;
- mudança de BSUID/username preserva a conversa;
- erros definitivos geram alerta e não entram em retry infinito.

## P0.5 — Aceitar leads sem telefone

Urgência: alta, necessária para usernames e formulários modernos.

Alterar a regra de identidade mínima. Um lead poderá ser criado quando possuir
ao menos um dos seguintes:

- telefone;
- BSUID;
- LID;
- username;
- email;
- `leadgen_id`;
- `ctwa_clid` associado a uma conversa.

Implementação:

1. Remover apenas a obrigatoriedade lógica do telefone; não remover o campo.
2. Usar `contact_id` como vínculo interno.
3. Adaptar CRM, roleta, inbox, busca, histórico e CAPI.
4. Mostrar claramente `telefone não compartilhado` no frontend.
5. Impedir campanhas telefônicas para contatos sem destino válido.

Critérios de aceite:

- formulário apenas com email é preservado;
- CTWA com BSUID e sem telefone entra no inbox e CRM;
- roleta distribui o lead normalmente;
- ações incompatíveis são desabilitadas com explicação;
- dados antigos permanecem inalterados.

## P1.1 — Migração aditiva do banco e backfill

Urgência: alta, mas somente após os P0 terem testes aprovados.

Passos:

1. Fazer backup e validar restore antes da migração de produção.
2. Criar novas colunas/tabela sem `DROP`, rename ou mudança destrutiva.
3. Preencher `contact_id` de forma idempotente.
4. Registrar telefones, BSUIDs, usernames e leadgen IDs existentes como
   identidades.
5. Detectar valores possivelmente LID armazenados como telefone.
6. Produzir relatório de conflitos, sem corrigi-los automaticamente.
7. Criar índices depois do saneamento.
8. Manter leitura dos campos legados durante todo o rollout.

Rollback:

- desativar o resolvedor novo;
- manter as colunas/tabelas novas sem uso;
- não apagar dados coletados;
- voltar a ler exclusivamente os campos legados.

## P1.2 — Saída multidentidade

Urgência: alta.

Regras por transporte:

- Evolution GO: usar o JID aceito pela sessão e preferir o identificador mais
  recente confirmado pelo próprio canal;
- Meta Cloud API: usar BSUID/`recipient` quando o telefone não estiver
  disponível;
- Cloud API tradicional: continuar usando E.164;
- nunca enviar LID como E.164;
- registrar destino tipado usado em cada tentativa;
- tentar alias alternativo somente quando a falha permitir fallback seguro.

Critérios de aceite:

- respostas funcionam para PN, LID, telefone e BSUID;
- nenhuma tentativa envia `@lid` como telefone;
- auditoria mostra transporte, tipo de identidade e resultado;
- fallback não duplica mensagens.

## P1.3 — Reconciliação de Lead Ads

Urgência: alta para evitar perda silenciosa de leads.

Implementação:

1. Buscar explicitamente os campos necessários do lead na Graph API.
2. Criar job periódico por página/formulário.
3. Guardar cursor e último `created_time` confirmado.
4. Comparar submissões da Meta com `meta_form_submissions`.
5. Inserir ausentes usando a mesma deduplicação por `leadgen_id`.
6. Alertar sobre token inválido, permissão removida e webhook atrasado.
7. Implementar paginação para formulários, páginas e ativos.

Critérios de aceite:

- webhook perdido é recuperado automaticamente;
- reprocessamento não duplica lead;
- atraso entre criação e captura é mensurável;
- falha de permissão aparece no painel operacional.

## P1.4 — Completar CAPI de Click-to-WhatsApp

Urgência: alta para atribuição e otimização de anúncios.

Implementação:

1. Separar builder CAPI de CRM genérico e builder de business messaging.
2. Preservar `ctwa_clid` bruto.
3. Incluir/validar `messaging_channel=whatsapp` e WABA conforme o contrato
   vigente da Meta.
4. Validar vínculo WABA, conta de anúncios e dataset.
5. Manter `event_id` estável e deduplicação.
6. Testar na categoria Messaging do Events Manager.
7. Auditar rejeições, matching e atribuição.

Nenhum payload será alterado antes da validação contra a documentação oficial
vigente e teste em ambiente controlado.

## P1.5 — Consentimento, preferências e templates

Urgência: média-alta.

Adicionar:

- origem, texto e data do opt-in;
- opt-out e preferências por categoria;
- bloqueio automático de marketing sem consentimento;
- sincronização de nome, idioma, categoria, qualidade e status do template;
- bloqueio preventivo de template pausado/rejeitado;
- frequência máxima por contato;
- tratamento separado de limite de marketing e falha técnica.

## P2.1 — Frontend e busca multidentidade

Urgência: média.

Exibir:

- telefone quando disponível;
- `@username`;
- LID e BSUID mascarados;
- canal/provedor;
- `telefone não compartilhado`;
- estado da resolução PN↔LID;
- conflito de identidade pendente.

A busca deverá localizar por telefone, username, BSUID, LID, email e
`leadgen_id`, respeitando permissões do tenant.

## P2.2 — Janelas, cobrança e qualidade

Urgência: média.

Adicionar:

- janela de atendimento de 24 horas;
- janela gratuita de entrada CTWA de 72 horas;
- categoria e custo estimado de template;
- contagem por mensagem entregue;
- qualidade de WABA/número/template;
- alertas de restrição e queda de qualidade.

Valores e regras devem ser obtidos da documentação oficial atual, sem fixar
preços permanentemente no código.

## P2.3 — Coexistência WhatsApp Business App + Cloud API

Urgência: média, conforme adoção pelos clientes.

Planejar:

- estado de coexistência por número;
- origem app/API da mensagem;
- mensagens enviadas manualmente;
- reconciliação de status;
- diagnóstico de dispositivos vinculados;
- comportamento de IA quando um humano responder pelo app.

## 6. Observabilidade obrigatória

Criar métricas e alertas para:

- mensagens por tipo de identidade;
- contatos somente LID;
- contatos somente BSUID;
- contatos sem telefone;
- pares PN↔LID resolvidos;
- conflitos e merges recusados;
- duplicidades evitadas;
- falhas de envio por tipo de identidade;
- mudanças de username/BSUID;
- webhooks e campos desconhecidos;
- tempo de captura de Lead Ads;
- leads recuperados pela reconciliação;
- status sent/delivered/read/failed;
- rejeições CAPI e de templates.

LID, BSUID, telefone e username devem ser mascarados nos logs e não devem ser
enviados integralmente ao Sentry.

## 7. Matriz mínima de testes

### Identidade

- LID nunca é normalizado como telefone.
- PN seguido de LID mantém uma conversa.
- LID seguido de PN mantém uma conversa.
- LID sem PN funciona.
- BSUID sem telefone funciona.
- mudança de BSUID preserva o contato.
- mudança de username preserva o contato.
- usernames iguais em contextos diferentes não causam merge.
- conflito de aliases não causa merge automático.

### Fluxos

- texto, imagem, áudio e documento via Evolution com LID.
- resposta via Evolution para LID/PN.
- resposta Cloud API por BSUID.
- CTWA com e sem telefone.
- formulário somente email.
- formulário e CTWA chegando em ordens diferentes.
- envio ao CRM, roleta, pausa da IA e handoff.
- CAPI por estágio e Purchase.
- status de entrega e falha.

### Persistência e segurança

- restart recarrega aliases corretamente.
- backfill pode rodar duas vezes sem duplicar.
- isolamento entre instâncias/tenants.
- concorrência de webhooks equivalentes.
- rollback para resolvedor legado.
- logs e Sentry sem identificadores completos.

## 8. Estratégia de rollout

1. Implementar e testar P0.1 isoladamente.
2. Capturar métricas sem mudar resolução (`shadow mode`).
3. Implementar P0.2 e comparar decisões nova/antiga.
4. Criar schema e backfill primeiro em banco descartável/restaurado.
5. Ativar o resolvedor em uma instância de teste.
6. Ativar leitura dupla, mantendo escrita antiga.
7. Ativar escrita dupla após estabilidade.
8. Habilitar por instância em pequenos lotes.
9. Só então expandir para todas as instâncias.
10. Manter feature flag e rollback durante pelo menos um ciclo operacional.

## 9. Gates antes de cada deploy

- autorização explícita do responsável;
- `git status` revisado e mudanças locais preservadas;
- backup do PostgreSQL e restore validado para migrações;
- testes backend completos;
- testes novos de identidade e regressão;
- lint e build do frontend quando aplicável;
- validação de payloads Meta em ambiente de teste;
- tag de rollback das imagens;
- `docker build` para mudanças de frontend;
- smoke test de Evolution, Cloud API, Lead Ads, CTWA, CRM e CAPI;
- monitoramento após deploy e critério objetivo de rollback.

## 10. Ordem executiva recomendada

1. P0.1 — parser tipado e proteção contra LID como telefone.
2. P0.2 — captura aditiva de PN/LID no Evolution.
3. P0.3 — aliases e resolvedor em shadow mode.
4. P0.4 — status e atualizações de identidade Cloud API.
5. P0.5 — leads sem telefone.
6. P1.1 — schema, auditoria e backfill.
7. P1.2 — saída multidentidade.
8. P1.3 — reconciliação de formulários.
9. P1.4 — CAPI específica de CTWA.
10. P1.5 — consentimento e templates.
11. P2.1 — frontend e busca.
12. P2.2 — custos, janelas e qualidade.
13. P2.3 — coexistência App + Cloud API.

Cada item deve ser planejado, implementado, testado e autorizado
separadamente. A conclusão de uma fase não autoriza automaticamente a próxima.
