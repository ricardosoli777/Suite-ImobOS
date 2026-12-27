# Entradas Instagram — spec e waves

Status: implementação local concluída; publicação e verificação de produção em andamento. Origem: pedido de Rica nesta sessão, 03/11/2026.

## Contrato

1. Menção: aceitar metadata.isStoryMention e o anexo legado. Aceite: ambos reconhecidos; DM, saída e botões preservados.
2. Resposta a Story: reconhecer metadata.storyReply e permitir filtro por Story/palavra; preservar DM quando não existir gatilho correspondente. Aceite: testes com/sem contexto e conversa ativa.
3. Referral: reconhecer metadata.referral e referral.received; permitir selecionar ref ou anúncio; clique sozinho não deve renovar autorização de envio. Aceite: fallback de DM e ausência de envio fora da janela.
4. Webhook: acrescentar assinatura referral.received mantendo eventos atuais; atualização controlada por conexão. Aceite: assinatura e deduplicação testadas, contas antigas continuam válidas.
5. Interface, diagnóstico e gerador IA compartilham os mesmos tipos e regras. Aceite: criação, edição e diagnóstico de cada tipo.
6. Comentário mantém primeira resposta privada textual enquanto o erro real reportado não for confrontado com a documentação do endpoint e suas condições. Botões em DM continuam permitidos dentro da janela. Aceite: regressões de comentário e DM.

## Waves

0. Baseline e contrato: testes existentes e investigação específica de private reply, incluindo erro Meta 2534066.
1. Compatibilidade de menção: teste vermelho, correção mínima, teste verde e build.
2. Resposta a Story: parser, resolução, API, UI e IA; testes de fallback e conversa ativa.
3. Referral: atribuição e gatilhos; distinguir clique de mensagem; deduplicação entre eventos diferentes.
4. Webhook: atualização compatível das assinaturas, diagnóstico e rollback por conexão.
5. Verificação integrada e documentação: matriz de permissões e evidências reais quando disponíveis.

## Loop obrigatório por wave

Testar baseline → registrar caso que falta → implementar → regressão → build → revisar diff → registrar evidências. Falha interrompe avanço à wave seguinte até correção.

## Limites

Inclui Live, comentário em anúncio, menção, resposta a Story e entrada por anúncio/link para Direct. Não inclui inventar eventos de novo seguidor nem criar campanhas pagas para testes. Teste sintético não é comprovação de entrega real. Produção exige evidência de saúde e caminho de rollback; nunca reenviar automaticamente eventos com efeito incerto.

## Evidências

- Baseline anterior: 130 testes worker, 179 backend, builds aprovados.
- Wave 1: teste novo demonstrou descarte de metadata.isStoryMention antes da correção.
- Waves 2–4: implementadas. Resposta a Story usa palavra opcional e pode receber postId pela API para filtrar o Story; interface usa qualquer Story da conta. Referral aceita ref/ID exato, guarda clique por até 24h e consome atribuição na mensagem seguinte. Conversas ativas mantêm prioridade. Assinatura nova é aditiva, e saúde de contas antigas continua exigindo somente os eventos anteriores.
- Verificação: 136 testes worker, 179 backend, 103 integração; builds backend/worker/frontend aprovados. Sem Live/anúncio reais disponíveis, entrega desses eventos continua pendente de comprovação real.
- Botões: primeira resposta privada de comentário permanece textual, considerando erro reportado pelo usuário e risco de consumir a resposta única. DM dentro da janela permite botões. A documentação pública Zernio anuncia suporte inline, mas isso não comprova elegibilidade de cada destinatário. Fontes: https://docs.zernio.com/changelog e https://docs.zernio.com/platforms/instagram.
- Não implementados por ausência de contrato verificado: novo seguidor, FAQ dedicado e Share to DM; não anunciar esses recursos como disponíveis.
