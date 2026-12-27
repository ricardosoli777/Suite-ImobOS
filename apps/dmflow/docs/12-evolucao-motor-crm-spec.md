# Evolução do motor e integração CRM

Data: 2026-11-01. Estado: plano autorizado; implementação iniciada localmente.
Fonte: solicitação de Rica e análise do código em main, base 71b5559.

Atualização de 02/11/2026: Rica revisou a entrada de mídias para imagem até
8 MB e áudio/vídeo até 25 MB, por tipo, substituindo o limite único anterior
de 20 MB. As seções abaixo preservam o histórico do contrato inicial. A regra
vigente usa bytes decimais (8.000.000 / 25.000.000), compartilhada entre UI,
API, preparação e armazenamento. Evidências atualizadas em docs/16.

## Prioridade revisada por Rica

CRM adiado em 2026-11-01: Rica ainda decidirá se fará essa integração.
O foco autorizado agora são melhorias internas do DmFlow. A arquitetura CRM
abaixo é proposta histórica, não compromisso de implementação. Não criar
conexões, adaptadores, blocos CRM ou alterações no KLEAD nesta sequência.

Ordem ativa: Wave 10 (correções e pausa humana), Wave 12 (blocos), Wave 14
(contatos, métricas, simulador e templates), Waves 16/17 (itens adicionados por
Rica: upload e Follow Gate com duas ações) e avaliação dos recursos internos
da Wave 15. Waves 11 e 13 ficam adiadas e dependem de nova decisão explícita.
Itens de métricas/templates/IA que dependem de CRM também ficam adiados.
As melhorias internas não dependem da integração. Numeração mantida para
preservar referências e histórico; ordem de execução segue esta revisão.

## Contrato e compatibilidade

Evoluir o motor existente em entregas pequenas. Preservar contas, contatos,
gatilhos, templates e definições existentes. Nenhum CRM é obrigatório para
executar automações. Não alterar gatilhos ativos para testar funcionalidades.
Separar resultado automatizado de homologação real e aceite pelo provedor de
entrega/leitura. Nenhum deploy está implícito neste plano.

## Loop obrigatório de cada etapa

1. Confirmar o achado e escrever critério de aceite.
2. Criar regressão relevante que reproduza o problema.
3. Aplicar a menor correção compatível.
4. Executar testes da etapa, regressões afetadas e checagem de tipos.
5. Corrigir falhas e repetir; registrar evidências antes de avançar.
6. Para publicação: backup/migração compatível quando necessária, CI e
   verificação do serviço; homologação externa somente em cenário autorizado.

## Waves (continuação do plano 07, sem substituir a Wave 9)

| Wave | Entregas e dependências | Aceite |
|---|---|---|
| 10A | Dados atualizados após captura/tag; primeira etapa | Próximas condições, mensagens e webhook recebem atributos/tags persistidos; pausas continuam funcionando |
| 10B | Separar autorização de DM de comentário; validar abertura privada | Comentário permite primeira resposta privada, mas não renova autorização de DM comum; resposta real permite continuar; expiração bloqueia |
| 10C | Postbacks vinculados à etapa/execução | Botão desconhecido, antigo ou de outra execução é ignorado e diagnosticado, sem avanço |
| 10D | Snapshot/versionamento por execução | Edição do fluxo não altera execução iniciada; migração define tratamento explícito para execuções legadas |
| 10E | Serialização por contato, deduplicação e retomadas | Eventos concorrentes/reentregas e retries não avançam duas vezes nem repetem efeitos; definir recuperação após falha entre API e persistência |
| 10F | Pausa humana básica e jobs | Assumir contato bloqueia automação e retomadas; devolver exige ação explícita; respeitar autorização de envio |
| 11 — adiada | CRM: decisão de implementar pendente | Sem implementação até decisão explícita de Rica |
| 12 | Captura validada, condições, tags e webhook | Validadores/tentativas/alternativas, operadores E/OU, tags sem repetição e remoção, caminhos distintos de sucesso/erro |
| 13 — adiada | Retorno comercial do CRM, condicionado à Wave 11 | Sem implementação até decisão explícita de Rica |
| 14 | Contatos, métricas, simulador e templates | Paginação/busca, campos visíveis, histórico por etapa, simulação sem chamadas reais e indicação de configuração pendente |
| 15 | IA, A/B e novos gatilhos | Custos/pausa/autorização respeitados; suporte do provedor confirmado antes de prometer recursos |
| 16 — implementada localmente | Upload direto de áudio/vídeo/imagem, até 20 MB por arquivo | Selecionar arquivo no dispositivo, sem colar URL; validar formato/tamanho, persistir e reutilizar com isolamento por workspace; respeitar limite efetivo de envio de cada mídia |
| 17 — implementada localmente | Follow Gate com Quero seguir e Já sigo | Abrir perfil para seguir, verificar relação ao confirmar, liberar apenas com confirmação positiva. Nenhuma liberação automática apenas por abrir perfil |

## Adição solicitada por Rica: upload e Follow Gate

Estado: implementados localmente após Rica pedir continuação e remoção da URL
dos blocos de mídia. O pacote aguarda publicação e homologação de envio externo.
Esses itens não substituem as correções internas em andamento; CRM segue adiado.

### Wave 16 — enviar arquivo do dispositivo

Objetivo do usuário: escolher áudio, vídeo ou imagem de até 20 MB sem precisar
usar um endereço de arquivo. A inspeção inicial encontrou apenas attachmentUrl.
A implementação acrescentou endpoint de upload, biblioteca e seleção/arraste,
progresso, prévia, cancelar e substituir; a definição guarda referência ao ativo.

Verificação documental: o Zernio oferece upload multipart em
[upload-direct](https://docs.zernio.com/messages/upload-media-direct), com limite
de 25 MB e remoção após sete dias. Isso torna 20 MB viável na entrada, mas não
garante envio de todos os tipos nem retenção para templates duradouros.

A [documentação Instagram](https://docs.zernio.com/platforms/instagram) distingue
limites de DM: imagem 8 MB, áudio/vídeo 25 MB. Logo, imagem de entrada de 20 MB
exige otimização para o limite do envio; confirmar qualidade e recusar se não
for possível. Formatos/codecs também precisam validação: MP3 não é listado como
áudio aceito pela DM do Instagram, apesar de poder ser aceito no armazenamento.

Plano técnico e critérios:
- Limite de entrada do DmFlow: 20 MB (20.000.000 bytes). Checar no navegador,
  proxy e backend; testar vazio, limite exato e limite +1 byte.
- Conferir assinatura real/MIME, extensão, dimensões e codecs. Se houver
  conversão de áudio/imagem, preservar original e registrar derivado/resultado.
- Escolher armazenamento persistente (avaliar MinIO existente); segregação
  por workspace, autorização de upload/leitura/exclusão e política de retenção.
- Não depender de URL temporária de sete dias em fluxos/templates salvos.
  Implementado: MinIO privado persistente; a execução lê o arquivo e faz um
  upload novo autenticado no Zernio, usando a resposta somente naquele envio.
  O operador não fornece URL, e o fluxo guarda assetId em vez de URL temporária.
- Preservar compatibilidade com nodes antigos que usam URL. Validar envio de
  cada tipo em conta autorizada e fila agendada depois da expiração simulada.
- Comentário continua abrindo com texto; mídia somente após resposta privada.

### Wave 17 — Quero seguir / Já sigo

Experiência desejada: após abertura textual e resposta por DM, mostrar
**Quero seguir** para quem quer seguir e **Já sigo** para pedir verificação.
O editor já permitia combinar URL com avanço/Follow Gate. A implementação
acrescentou ação específica Abrir meu perfil para seguir e configuração rápida
dos dois botões; o perfil é resolvido pela conta do gatilho sem URL manual.

Verificação: o Zernio documenta consulta follow-status e botões de confirmação,
mas não foi encontrado um comando documentado para seguir uma conta Instagram
em nome da pessoa. O caminho a homologar é abrir o perfil, a pessoa seguir no
Instagram e retornar para confirmar; abrir o perfil não comprova que seguiu.
Fonte: [Instagram / perfil e automações](https://docs.zernio.com/platforms/instagram).

Critérios:
- Quero seguir abre o perfil da conta correta; nunca segue automaticamente nem
  libera conteúdo apenas por clique no link.
- Já sigo consulta follow-status com refresh=true e segue pelo botão protegido.
- true libera; false mantém convite quando explicitamente retornado; null ou
  erro significam estado desconhecido, não ausência de follow nem confirmação.
- Verificação deve ocorrer após interação privada. Não pedir a relação de um
  primeiro comentarista como se comentário tivesse concedido consentimento.
- Investigar se existe evento confiável de mudança de follow. Sem comprovação,
  não prometer liberação automática ao seguir. Polling, se adotado, precisa
  prazo, limite de consultas/custo, janela válida e respeito à pausa humana.
- Testar seguidor, não confirmado, desconhecido, erro, abrir perfil sem seguir,
  seguir e voltar, conta errada e botão antigo. Conteúdo liberado no máximo uma
  vez. Atualizar simulador e templates junto da implementação.

Evidências: upload no limite exato de 20 MB e limite+1, JPEG/PNG/WebP reais,
conversão WAV→M4A, vídeo MP4 real, envio com fronteira Zernio simulada, isolamento
de workspace e remoção protegida. Cliente S3 testado em bucket MinIO QA real:
bytes preservados e acesso anônimo negado; bucket removido. Simulador prova
que Quero seguir sozinho não libera. Campo de URL removido de imagem/áudio/vídeo;
fontes legadas continuam executáveis internamente para preservar os fluxos.

## Integração com KLEAD ou outro CRM

Arquitetura proposta: bloco CRM -> operação persistida/outbox -> fila -> adaptador
do CRM -> API remota. A definição do fluxo guarda conexão/mapeamento, nunca o
segredo. Credencial cifrada, RBAC e isolamento por workspace, sem expor tokens
em logs, exportações ou simulador. Destinos HTTP precisam proteção contra SSRF,
redirecionamentos e acesso indevido à rede interna; ambientes privados exigem
política explícita de destinos autorizados.

Contrato comum: testar conexão, upsert de lead por identidade externa e obter
resultado (ID remoto e URL autorizada). Adaptadores declaram capacidades; um
CRM sem recurso não deve parecer compatível por configuração fictícia. KLEAD
é o primeiro candidato; conector HTTP genérico é outra opção, não suporte
automático a qualquer CRM.

Identidade externa estável: workspace + conta Instagram + contato. Telefone
não é requisito nem identidade universal. Criar sem telefone só se o destino
suportar. Mapeamentos explícitos para nome, telefone, email, orçamento, região,
tags e contexto; valores ausentes não apagam dados comerciais. Definir campos
controlados pelo CRM e campos atualizáveis pelo DmFlow.

Cada operação recebe chave idempotente, estado pending/running/succeeded/failed,
tentativas e erro sanitizado. Retry transitório usa backoff; erro permanente
segue caminho de erro. Se o destino não garantir idempotência, reconciliar por
identidade externa; timeout após criação remota é estado incerto, não autorização
para criar novamente. DmFlow mostra vínculo e sincronização; KLEAD controla
responsável, Kanban e situação comercial.

Antes da Wave 11: auditar a API atual do KLEAD, suas permissões e instâncias,
suporte sem telefone, regras de merge e idempotência. Não presumir endpoints.
Retorno comercial usa webhook assinado/autenticado, identificação de evento,
controle de ordem e prevenção de ciclos de sincronização.

## Estado e evidências

- 10A implementada e verificada localmente: recarga do contato após captura/tag,
  antes de executar próximos blocos. Sem migração ou mudança de definição.
- Evidências: 49 testes worker (3 regressões novas), 61 backend, 2 DB e 16
  integração/UI/pipeline: 128 aprovados. Tipos worker e diff-check aprovados.
  Integração inicialmente bloqueada por permissão de leitura do sandbox;
  repetida com permissão ampliada e aprovada. Nenhum teste enviou DM real.
- 10B, primeira iteração: separou comentários de autorização privada.
  A versão final usa lastInboundAt para atividade e lastPrivateInboundAt para
  autorização. Comentário cria janela privada nula e não renova janela existente.
  Primeira resposta privada continua no caminho específico, com pausa Zernio.
  Regressão reproduziu falha antes da correção; depois, 51 testes worker e 16
  integração passaram, assim como a checagem de tipos do worker.
  A reconciliação legada foi implementada em migração aditiva e validada com
  fixtures reais em banco QA separado. Datas históricas foram preservadas.
- Continuação: Waves 10, 12 e 14 implementadas localmente; detalhes e limites em
  [relatório de implementação](13-melhorias-internas-verificacao.md). Inclui
  snapshot/migração legada, escopo de postback, proteção de concorrência,
  estados incertos, pausa humana, captura validada, condições, tags, webhooks
  protegidos/mapeados, navegação, métricas, atribuição, simulador e templates.
- Nenhum deploy deste pacote. Homologação externa após publicação continua
  distinta de testes locais e de QA PostgreSQL. Wave 15 permanece avaliação
  posterior de IA/A-B/gatilhos comprovados; não anunciar como pronta.
- Baseline: Zernio comentário -> primeira DM textual -> aguarda resposta;
  preservar essa sequência nos testes. Follow Gate real ainda exige homologação.
