# Integrações externas

## Zernio
Objetivo: uma experiência de configuração central, aproveitando a conexão Instagram existente no DMFlow e adicionando Meta Ads ao KLEAD. Madison poderá reutilizar a conexão de anúncios quando suportado e autorizado. Nenhuma garantia de duas conexões gratuitas cobrirem todos os recursos.

- Separar perfis, conexões, páginas e contas de anúncios; uma conexão não equivale a acesso irrestrito a todos os portfólios.
- Listar somente contas autorizadas, permitir seleção e revogação. Validar permissão de Lead Ads e página/formulário.
- KLEAD recebe lead.received por webhook, e consulta/reconcilia quando necessário.
- Validar formato, assinatura conforme documentação vigente, timestamp/replay quando suportado, identificadores e origem. Produzir resposta de sucesso após persistência durável.
- Deduplicar por provedor + identificador estável do evento/lead, com restrição atômica; não apenas por e-mail/telefone.
- Timeout, retries com backoff, rate limit, fila de falhas e reprocessamento controlado. Evitar disparo duplicado de SDR.
- Não encaminhar eventos de Instagram ao KLEAD indiscriminadamente. Validar recursos, quotas, cobrança e versão de API no contrato vigente.
- Guardar chaves apenas no backend, não em browser, logs ou Git.
- Manter contingência da integração Meta existente até equivalência de leads, métricas e conversões.

Referências oficiais: [conexões](https://docs.zernio.com/guides/connecting-accounts), [Meta Ads](https://docs.zernio.com/platforms/meta-ads), [lead forms](https://docs.zernio.com/platforms/meta-ads/lead-forms), [webhooks](https://docs.zernio.com/webhooks).

## Conexões entre módulos
Consultar [mapa de integrações](mapa-integracoes.md). Avaliar Madison–KLEAD para indicadores comerciais (visitas/propostas/vendas) e outros fluxos opcionais sem acoplamento obrigatório. API e eventos autenticados, versionados; dados mínimos e correlação somente se viável.

## Evolution Go
Preservar o conector WhatsApp e sessões já existentes do KLEAD. Verificar compatibilidade, termos da plataforma e alternativa oficial. Não compartilhar token ou sessão com outro módulo sem contrato específico.

## Telefonia
Asterisk local + operador SIP externo contratado pelo cliente; preservar configuração, segurança e funções. Validar NAT, mídia, WebRTC, codecs, autorização e limites do tronco em staging.

## IA
Provedores externos conforme configuração e custo. Segredos por instalação; limites de uso, tratamento de erros e supervisão humana. Madison não deve realizar alterações de anúncios por padrão.

## SMTP
Usar provedor de e-mail transacional para autenticação/avisos quando necessário. Não incorporar MailLead ou campanha de e-mail.
