# ImobOS Core — dashboard

Componente novo. Não contém lógica de CRM, telefonia, automação ou renderização.

## Requisitos
- Domínio principal, menu persistente para módulos habilitados, navegação aos subdomínios e identidade global. Ordem oficial: Visão geral, Conteúdo, Anúncios, Automação, CRM, Prospecção, Conexões, Configurações.
- Autenticação via IdP (OIDC), gestão de perfis e acesso. Não substituir autorização dos módulos.
- Visão geral com métricas reais agregadas através de adapters e APIs; indicador indisponível quando não disponível, sem números inventados.
- Central de conexões e status (Instagram, Meta Ads, WhatsApp, telefonia, IA) com segredos restritos ao backend.
- Configuração da instância, tema, módulos e versão. Área administrativa com diagnóstico, estado de backup e updates.
- Sem iframe como solução definitiva, sem acesso direto às tabelas de outros apps, sem docker.sock exposto.

## Integração
Manifesto de módulo (proposto): id, nome, versão, subdomínio, URL, health/readiness, capacidades, requisitos, estado e versão do contrato. API de métricas com intervalo e fonte, autenticação serviço a serviço. UI tolera módulos offline e indisponibilidade parcial. Instalar somente módulos homologados.

## Aceite
Login único sem sessão compartilhada insegura, acesso por permissão, rotas corretas, métricas verificáveis, menu/tema consistente, status de módulo offline e navegação funcional. Implementação só após contrato mínimo, testes e aprovação.
