# Visão e escopo

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

imobOS é uma suíte self-hosted de aquisição e operação comercial para corretores e pequenas equipes imobiliárias.

## Jornada
1. Prospectar por telefone (Oferta Ativa).
2. Criar conteúdo (Studio) e captar interesse pelo Instagram (DMFlow).
3. Monitorar anúncios (Imob Ads) e captar formulários da Meta (KLEAD).
4. Atender, qualificar e converter no CRM (KLEAD).

## Requisitos
- Instância independente por cliente, em uma VPS e domínio de sua propriedade.
- Dashboard central com menu de módulos, acesso único, tema comum e estado das conexões.
- Módulos autônomos implantados por subdomínios, mesma experiência sem misturar seus dados.
- Instalação única, recuperação, atualização e suporte documentados.
- Integrações externas por APIs (Zernio, operador SIP, IA, SMTP quando necessário).

## Fora do escopo inicial
MailLead, hospedagem distribuída/híbrida, SaaS multi-tenant compartilhado, disparos em massa do KLEAD, reconstrução ampla, fusão de contatos automaticamente, mudança de provedor de telefonia e execução autônoma de alterações de anúncios por padrão.

## Entrega
A documentação é proposta de fundação v0.1, não garantia de produto pronto. MVP: Core, KLEAD, Oferta Ativa e DMFlow homologados. Madison e Studio passam por gates próprios antes de serem incluídos no instalador completo. O escopo comercial definitivo e assistência pós-venda serão definidos pelo proprietário.


## Architecture reconciliation — Phase 001

All named applications belong to one modular source monorepo, retaining their existing architectures and business/data boundaries. MailLead remains excluded. Initial source integration, the Core, application adoption of the existing official shared-token foundation, public authentication adapters and unified installer await implementation authorization. The Studio mapping is confirmed; a partial rollout is not the complete target suite.
