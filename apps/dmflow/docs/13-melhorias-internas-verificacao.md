# Melhorias internas — implementação e verificação

Data: 2026-11-01. Agente: Codex. Base: main 71b5559.
Estado: alterações locais; não publicadas. CRM excluído desta entrega por decisão de Rica.
Especificação: [Waves 10–15](12-evolucao-motor-crm-spec.md).

## Entregas implementadas

| Área | Comportamento |
|---|---|
| Janela privada | lastInboundAt continua registrando atividade; lastPrivateInboundAt só é atualizado por DM/postback. Comentário não autoriza DM comum. Primeira resposta privada segue pelo endpoint próprio |
| Migração da janela | Preenche a data privada com evidência de evento incoming Instagram associado à mesma conta/workspace/participante. Preserva a data histórica. Sem evidência, exige nova interação privada |
| Dados atualizados | Cada etapa lê contato atualizado; captura, tag e resposta de webhook propagam dados persistidos |
| Snapshot | Novas execuções fixam definição/versão/origem ao iniciar; migração fixa a definição disponível no upgrade para legadas ativas. Não reconstrói versões históricas já perdidas |
| Botões | Novos payloads vinculam execução e etapa. Botão fora da etapa/destino inválido é ignorado. Legados aceitam somente destinos existentes entre os botões da etapa atual |
| Concorrência | Lock PostgreSQL por conta/participante, em pool separado para não esgotar conexões do motor; impede segundo fluxo ativo e disputa entre evento e retomada |
| Falhas incertas | Evento/job iniciado e sem confirmação não repete efeitos automaticamente. Estado incerto é diagnosticado; só falhas anteriores aos efeitos podem ser reenfileiradas pelo painel |
| Atendimento humano | Assumir conversa na Inbox pausa novas execuções e blocos seguintes; jobs agendados respeitam a pausa. Devolver é explícito. Não cancela uma requisição já enviada ao provedor |
| Captura | Texto, email, telefone, número, moeda em reais, data e opções; mensagem de correção, tentativas e alternativa. A resposta que abre a thread após comentário não preenche uma pergunta ainda não enviada |
| Condições/tags | Igual/diferente, contém, comparações, vazio, tag, E/OU. Tags adicionadas sem duplicar e remoção preservando outras |
| Webhook | Cofre de Bearer token cifrado por workspace, referência sem segredo no fluxo, HTTPS público, DNS validado e fixado na conexão, sem redirect, timeout/limite de resposta, mapeamento JSON e alternativa de erro |
| Tentativas webhook | Até 3 para HTTP 429/5xx somente quando o operador confirma idempotência do destino. Timeout permanece incerto. Chave estável por execução/etapa |
| Personalização | Usa dados atuais; campos ausentes não vazam marcadores. Aceita fallback como `{{region|sua região}}` |
| Contatos/Inbox | Busca, paginação, filtros por conta/tag/período, histórico paginado e campos capturados |
| Métricas | Aceite separado de falhas/bloqueios/fila manual/webhooks; passagens por etapa; estados de execução, qualificados pela tag explícita e espera superior a 24h sem chamá-la de abandono comprovado |
| Links | Identificação assinada liga novos cliques à execução e origem. Links antigos ou adulterados continuam redirecionando sem inventar atribuição |
| Simulador | Execução local sem fetch/envio/jobs. Reutiliza validação/condições do pacote flow-core; simula resposta, botão, follow gate, captura e sucesso/erro de webhook |
| Templates | Comentário e Follow Gate com abertura textual, qualificação/orçamento, agenda e transferência humana. Editor mostra pendências de configuração |

## Evidências e limites

- Testes de workspaces e pipeline usam fronteiras DB/Redis/HTTP controladas.
  Não equivalem a envio real de Instagram nem prova de entrega/leitura.
- Migrações executadas em banco PostgreSQL descartável separado na VPS.
  Fixtures comprovam que comentário não abre janela e DM válida abre; timestamps
  anteriores são preservados. Duas sessões confirmaram contenção do lock real.
  Banco QA removido; banco de produção não alterado.
- Simulador é ferramenta de lógica, não certificação de contrato do provedor,
  de credencial, de mídia, de janela privada ou de resultado comercial.
- `Follow Gate`: estado Zernio desconhecido interrompe a liberação; não
  transforma ausência de informação em confirmação de seguidor.
- Novos eventos de comentário/DM devem ser homologados após deploy em conta
  autorizada. Nenhuma mensagem real foi enviada nesta implementação local.
- IA, A/B e gatilhos adicionais continuam dependentes da avaliação da Wave 15;
  não foram anunciados como implementados. CRM e retorno comercial seguem adiados.

## Publicação compatível

1. CI deve gerar cliente Prisma, compilar flow-core e demais workspaces,
   executar testes e publicar imagens com a mesma revisão.
2. Fazer backup de dados/configuração e registrar as imagens anteriores.
3. Pausar o consumidor worker durante a transição; webhook pode continuar
   enfileirando. Aplicar migrations usando a imagem nova, não o migrate antigo.
4. Atualizar backend, worker e frontend; conferir /health, fila, réplicas e logs.
   A migração adiciona campos/tabelas e preserva dados; não remover colunas.
5. Validar comentário -> DM textual -> resposta -> Follow Gate, captura ->
   condição -> mensagem, pausa humana e retomada. Usar conta de teste autorizada.
6. Em falha, parar novos consumidores e restaurar imagens compatíveis; avaliar
   janela privada ao reverter código antigo. Não apagar dados novos às cegas.

## Uso no painel após publicação

- Inbox: Assumir conversa / Devolver à automação, filtros, páginas e campos.
- Editor: escolher formato na captura, condições E/OU e operação da tag.
- Webhook: salvar credencial protegida, mapear retorno e escolher caminho de erro.
- Editor: Simular, informar uma resposta por linha ou o nome exato do botão.
- Etapas executadas: consultar passagens registradas desde a atualização.
- Visão Geral: diagnóstico e reprocessamento de falhas sem efeitos; resultados
  incertos exigem revisão do provedor, não um novo envio automático.

## Verificação final

### Continuação — Waves 16/17

- Removido o campo de URL de imagem, áudio e vídeo. Seleção/arraste, progresso,
  cancelar, prévia autenticada e reutilização de arquivo salvo. Os nodes
  antigos mantêm compatibilidade interna; substituir mídia salva remove a URL
  antiga da nova definição.
- Backend recebe um arquivo por upload, até 20.000.000 bytes, com RBAC e
  isolamento por workspace. Imagem JPEG/PNG/WebP estática é validada pelos bytes
  (até 40 MP), orientada e ajustada a até 8 MB, preservando transparência PNG.
  Áudio é verificado com ffprobe e convertido a M4A/AAC; vídeo tem contêiner
  e faixas verificados. Ferramentas não têm acesso a protocolos de rede.
- MinIO privado guarda o arquivo de modo persistente. O fluxo só guarda assetId.
  No envio, o worker carrega os bytes e faz upload autenticado novo ao Zernio;
  nenhuma URL temporária é persistida no fluxo. Janela privada é verificada antes
  de ler/enviar. Exclusão é recusada enquanto houver referência em fluxo,
  template ou snapshot de execução.
- Ação Quero seguir resolve o perfil da conta conectada; Já sigo usa postback
  vinculado à execução/etapa e consulta com refresh. Informação desconhecida
  mantém bloqueio e explica à pessoa como confirmar. Não foi implementado
  polling nem anunciado evento automático de follow sem suporte comprovado.
- Cliente S3 compatível com MinIO e Sharp atualizados após auditoria das
  dependências selecionadas. Nenhum alerta reportado para client-s3, Sharp ou
  multipart na consulta final; não significa auditoria limpa de todo o legado.
- Novo script scripts/qa_media_storage.py verifica gravação/leitura e acesso
  anônimo negado em bucket temporário real, com limpeza confirmada. Não altera
  buckets de produção. Migração media_assets também validada no PostgreSQL QA.

### Preparação de publicação para mídias

- Backend e worker precisam de MEDIA_STORAGE_ENDPOINT, MEDIA_STORAGE_BUCKET,
  MINIO_ROOT_USER e MINIO_ROOT_PASSWORD. A stack Swarm já repassa esses campos;
  usar as credenciais existentes sem imprimi-las. Preferir acesso restrito ao
  bucket quando houver credencial dedicada disponível.
- A imagem backend inclui ffmpeg/ffprobe. CI instala ffmpeg para as regressões
  reais de conversão. Novo workspace packages/media é compilado e copiado nas
  imagens que o utilizam.
- Backup agora precisa cobrir banco, chave de cifragem e volume MinIO. Não basta
  o dump SQL para restaurar arquivos referenciados. Configurar e testar a
  restauração conjunta antes de tratar o armazenamento como recuperável.

### Resultado final da continuação

- 219 testes aprovados: DB 4, mídia 6, backend 79, worker 105,
  integração/UI/pipeline 25.
- Build completo e lint aprovados. Aviso pré-existente de img no sidebar e
  aviso CJS do Vite não impediram a execução.
- Migrações, fixtures de janela/snapshot e contenção PostgreSQL aprovadas no
  banco QA descartável; remoção do banco confirmada.
- diff-check aprovado. Sem commit, push ou deploy deste pacote nesta etapa.
- Waves 16/17 implementadas localmente: upload até 20 MB e Quero seguir / Já sigo.
  Campo de URL de mídia removido; URLs de fontes antigas ficam apenas na
  compatibilidade interna, sem campo de edição no painel.
- Revalida janela e atendimento humano depois do upload e antes de enviar;
  se a pessoa for assumida durante o upload, preserva a etapa como pausada para
  devolução explícita. Nenhuma mensagem é enviada nesse caso.
- Homologação de mídia no Instagram real e publicação ainda pendentes. Os
  testes de envio usam fronteira HTTP simulada; MinIO e conversores foram reais.

### Consolidação Git antes de Roteador/IA

Por solicitação de Rica, a etapa foi consolidada no commit 3e8fbe8 antes de
iniciar qualquer implementação de Roteador ou criação por IA. A conferência
repetiu 219 testes, build e lint com sucesso. A SPEC e o plano seguintes ficam
em commit separado de documentação. Push não implica deploy; homologação de
envio real e publicação continuam pendentes.
