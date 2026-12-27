# Verificação de automações

Em **Triggers**, cada automação tem uma ação visível **Verificar**. O resultado aparece logo abaixo da automação, inclusive em caso de erro.

A verificação consulta o estado salvo do fluxo, a condição de entrada, a conta, a conexão com o provedor, a fila de eventos e os consumidores registrados no Redis. No Zernio, confere também o webhook remoto: existência, ativação, URL, eventos, filtros de conta/perfil, grupos bloqueados e segredo quando retornado pela API. Não altera o webhook e não envia mensagens.

**Configuração verificada** significa que essas consultas passaram. Não comprova entrega de DM nem recebimento de um evento externo. Uma falha temporária ou falta de permissão para consultar o Zernio é exibida como pendência.

O endpoint é `POST /triggers/:id/check`, exige OWNER/ADMIN do workspace e retorna `ok`, `checkedAt`, `checks`, `deliveryVerified: false` e uma explicação do alcance. O endpoint antigo `/test` permanece para compatibilidade, mas não é usado pelo botão novo. Ele continua recusando eventos sintéticos para contas Zernio.

## Validação automatizada

Execute na raiz:

```bash
npm test
npm run lint
npm run build
```

`npm test` inclui os testes dos workspaces e `npm run test:integration`.

Os testes de integração em `tests/zernio-pipeline.test.ts` executam o webhook Fastify com HMAC, o consumidor do worker, os parsers, a seleção do trigger, o motor de fluxo e o serviço de envio. Postgres, Redis/BullMQ e a API externa são substituídos por implementações em memória/respostas controladas. Cobrem DM, reentrega do mesmo evento, comentário com resposta privada e retomada por DM, assinatura inválida, conta incorreta e falha do provedor. Não acessam contas reais nem comprovam funcionamento da instalação em produção.

Os testes de serviço cobrem as duas chaves do Zernio, fallback da chave primária do ambiente, isolamento da chave secundária, janela de mensagens e registro de falha. Os testes de interface cobrem renderização do diagnóstico e apresentação legível de erros; não substituem uma sessão de navegador autenticada.

O editor compara o conteúdo persistido para mostrar alterações pendentes. Seleção e medição visual de nodes não tornam um fluxo não salvo. Edições feitas durante uma gravação continuam pendentes até serem enviadas. A regressão está em `tests/flow-editor-persistence.test.ts`.

## Contrato do Zernio

A verificação utiliza `GET /v1/webhooks/settings`, que retorna `webhooks`. O contrato está na [documentação de webhooks](https://docs.zernio.com/webhooks) e no [modelo oficial da resposta](https://github.com/zernio-dev/zernio-php/blob/main/docs/Model/GetWebhookSettings200Response.md). Os filtros e estados seguem o [modelo oficial de webhook](https://github.com/zernio-dev/zernio-php/blob/main/docs/Model/Webhook.md); os grupos `messages` e `engagement` seguem a [documentação de permissões](https://docs.zernio.com/multi-tenant).
