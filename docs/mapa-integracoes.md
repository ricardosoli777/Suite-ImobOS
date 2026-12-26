# Mapa de integrações — proposta

Cada aplicativo funciona individualmente. Integração opcional somente quando houver valor, API disponível, autorização e isolamento. Não ler ou escrever tabelas de outro módulo.

| Origem | Destino | Objetivo | Estado |
|---|---|---|---|
| Studio | Zernio | Publicação de conteúdo aprovada | Avaliar |
| Zernio | DMFlow | Eventos Instagram, automação e inbox | Conector existente documentado; verificar |
| Zernio | KLEAD | Meta Lead Ads → CRM/inbox | Planejado (KL-001) |
| Zernio | Madison | Dados e gestão de anúncios | Upstream documentado; verificar permissões |
| Madison | KLEAD | Indicadores comerciais de campanha, visitas, propostas e vendas | Avaliar contrato, dados e atribuição |
| DMFlow | KLEAD | Transferência explícita de lead qualificado | Opcional após aprovação |
| Oferta Ativa | KLEAD | Registrar oportunidade de chamada | Opcional após aprovação |
| Módulos | Core | Métricas agregadas, status e conexão | Contratos a construir |

## Auditoria API
Para cada integração: endpoints reais e versão, mecanismo de autenticação, escopos, esquema, origem/destino, titularidade dos dados, rate limit, custo, timeout, retries, idempotência, validação e assinatura, modo de falha, teste e documentação oficial. Sem inventar endpoints.

## Madison ↔ KLEAD
Investigar chaves de correlação Meta (accountId, campaignId/adId/formId e identificador de lead quando disponíveis), consistência de origem, janela de atribuição e qualidade de dados. Priorizar agregados de campanha e não enviar informações pessoais sem necessidade e autorização. Separar métricas de anúncio (CPL) de métricas comerciais (visitas, propostas, vendas) e explicar dados incompletos. Não atribuir vendas sem evidência.

## Central de conexões
Core deve planejar acesso e status, configuração segura e referências de credenciais, sem exigir uso do Core para funções autônomas do módulo. Zernio pode compartilhar conexões autorizadas quando o contrato e plano permitirem; não duplicar consumidores sem roteamento e deduplicação. Verificar quotas, páginas e escopos. Nenhuma alteração real de anúncios ou publicação sem aprovação.
