# Publicação no Instagram e automação criada por outro sistema

Status: API publicada em produção no backend sha-beda485; contrato, waves, acesso e evidências em docs/25-integracao-externa-spec-waves-loops.md. Origem: pedido de Rica em 02/11/2026.

## Resultado desejado

Um sistema externo cria a imagem/vídeo e a legenda, publica no Instagram e
registra no DMFlow o fluxo e o gatilho daquele post, sem montagem manual no painel.

## Primeira versão proposta

1. O sistema externo prepara o conteúdo e a definição do fluxo, ou escolhe um template.
2. O DMFlow valida previamente o fluxo e os recursos necessários.
3. O sistema externo publica pelo Zernio ou pelo publicador que já utiliza.
4. Aguarda confirmação da publicação e obtém o ID real da mídia no Instagram.
5. Envia ao DMFlow a instância, esse ID, o fluxo/template, a palavra-chave e a
   resposta pública opcional. O DMFlow valida, aprova e cria o gatilho.
6. O sistema externo recebe os IDs do fluxo/gatilho e o estado final.

O ID interno da tarefa de publicação não substitui o ID do post no Instagram.
O parser atual de comentários do DMFlow correlaciona o gatilho com
`comment.platformPostId` recebido do Zernio.

## O que já existe e o que falta

Já existem APIs internas para criar fluxos, validar/aprovar, criar gatilhos e
consultar instâncias. São protegidas pela sessão do painel e workspace; não há
autenticação própria de integração externa nem endpoint de publicação.

Para uma integração estável, implementar:

- Chave de integração revogável e vinculada a um workspace, com permissões
  para consultar instâncias, criar/aprovar fluxos e criar gatilhos.
- Uma operação de orquestração que reúna a validação e o registro do fluxo/gatilho.
  O endereço e o formato do endpoint serão definidos na implementação.
- Identificador externo/idempotência: repetir uma solicitação não deve criar
  posts, fluxos ou gatilhos duplicados.
- Estado persistido e repetição apenas da etapa que falhou. Se o post foi
  publicado e o cadastro do gatilho falhou, corrigir o gatilho sem republicar.
- Confirmação assíncrona para agendamento/processamento de vídeo e registro dos
  resultados, com consulta de status e callback opcional autenticado.

Nesta primeira versão, o publicador externo continua responsável pela publicação.
Se for desejado que o próprio DMFlow publique/agende, adicionar também a integração
de publicação e o acompanhamento do ciclo do post; essa parte não existe hoje.

O Zernio documenta publicação de feed, carrossel e Reels pela API e eventos de
publicação. Também descreve idempotência e falhas parciais, que precisam ser
tratadas antes de considerar a postagem concluída:
[Instagram](https://docs.zernio.com/platforms/instagram),
[eventos](https://docs.zernio.com/),
[idempotência](https://docs.zernio.com/changelog),
[tratamento de falhas](https://docs.zernio.com/guides/error-handling).
