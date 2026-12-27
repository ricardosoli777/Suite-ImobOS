# Integrações externas

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

## Zernio
Objetivo: uma experiência de configuração central, aproveitando a conexão Instagram existente no DMFlow e adicionando Meta Ads ao KLEAD. Madison poderá reutilizar a conexão de anúncios quando suportado e autorizado. Nenhuma garantia de duas conexões gratuitas cobrirem todos os recursos.

- Separar perfis, conexões, páginas e contas de anúncios; uma conexão não equivale a acesso irrestrito a todos os portfólios.
- Listar somente contas autorizadas, permitir seleção e revogação. Validar permissão de Lead Ads e página/formulário.
- KLEAD receives version-correct Meta lead-form events through the new Zernio adapter; freeze the actual v2 schema and reconcile missed submissions.
- Validar formato, assinatura conforme documentação vigente, timestamp/replay quando suportado, identificadores e origem. Produzir resposta de sucesso após persistência durável.
- Persist atomic delivery identity and canonical Meta submission identity across direct/Zernio intake for the same authorized binding; email/phone alone is insufficient.
- Timeout, retries com backoff, rate limit, fila de falhas e reprocessamento controlado. Evitar disparo duplicado de SDR.
- Não encaminhar eventos de Instagram ao KLEAD indiscriminadamente. Validar recursos, quotas, cobrança e versão de API no contrato vigente.
- Guardar chaves apenas no backend, não em browser, logs ou Git.
- Manter contingência da integração Meta existente até equivalência de leads, métricas e conversões.

Referências oficiais: [conexões](https://docs.zernio.com/guides/connecting-accounts), [Meta Ads](https://docs.zernio.com/platforms/meta-ads), [lead forms](https://docs.zernio.com/platforms/meta-ads/lead-forms), [webhooks](https://docs.zernio.com/webhooks).

## Evolution Go
Preservar o conector WhatsApp e sessões já existentes do KLEAD. Verificar compatibilidade, termos da plataforma e alternativa oficial. Não compartilhar token ou sessão com outro módulo sem contrato específico.

## Telefonia
Asterisk local + operador SIP externo contratado pelo cliente; preservar configuração, segurança e funções. Validar NAT, mídia, WebRTC, codecs, autorização e limites do tronco em staging.

## IA
Provedores externos conforme configuração e custo. Segredos por instalação; limites de uso, tratamento de erros e supervisão humana. Madison não deve realizar alterações de anúncios por padrão.

## SMTP
Usar provedor de e-mail transacional para autenticação/avisos quando necessário. Não incorporar MailLead ou campanha de e-mail.


## Phase 001 verified-source boundary

The existing DMFlow/Madison Zernio clients are reuse references, not installed KLEAD integrations. The [KLEAD plan](fase-001/06-klead-change-plan.md) covers bulk removal only; the latest request additionally mandates [Zernio intake tasks MP-030–035](master-plan/06-api-integrations.md), separately from broadcast removal. Prior r2 deferral is retained as history. Lead Ads consent/coverage must be checked independently of Instagram messaging. No account connection, subscription, ad mutation or billable request occurred.
