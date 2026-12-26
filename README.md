<p align="center">
  <img src="docs/assets/banner.svg" alt="ImobOS — Sistema operacional imobiliário" width="100%">
</p>

# ImobOS

**Da primeira prospecção ao fechamento: uma suíte de aquisição e operação comercial para corretores de imóveis.**

ImobOS reúne cinco aplicações independentes em um **único monorepo**, instalado na VPS do cliente, com domínio próprio, autenticação central e identidade visual comum.

> **Estado:** v0.2 — fundação do monorepo e planejamento. Este repositório ainda não fornece um instalador funcional nem uma distribuição homologada.

## Módulos

| Módulo | Papel | Endereço de exemplo | Estado |
|---|---|---|---|
| 1. Conteúdo — Imob Studio | Carrosséis e vídeos curtos | studio.exemplo.com.br | Repositório de origem a confirmar |
| 2. Anúncios — Madison | Auditoria e gestão de anúncios | ads.exemplo.com.br | Incorporação proposta |
| 3. Automação — DMFlow | Automação de Instagram | dm.exemplo.com.br | Adaptação pendente |
| 4. CRM — KLEAD | CRM, SDR, inbox e leads de anúncios | crm.exemplo.com.br | Adaptação KL-001 |
| 5. Prospecção — Oferta Ativa | Discador e telefonia | oa.exemplo.com.br | Adaptação pendente |
| ImobOS Core | Dashboard, identidade e administração | exemplo.com.br | A construir |
| Identidade | Provedor de autenticação | auth.exemplo.com.br | A definir |

O MailLead não integra o escopo.

## Princípios

- Uma VPS por instalação; serviços de aplicação e dados locais.
- Domínio do cliente registrado antes da instalação; DNS automatizado quando houver autorização.
- Um único repositório GitHub; módulos, bancos e credenciais independentes. Não fundir lógica de negócio.
- Docker, Traefik, PostgreSQL e demais serviços compartilhados somente quando compatíveis.
- Zernio para as integrações de Instagram e Meta Ads, conforme permissões e plano.
- Sem reescritas desnecessárias: adapters, branches, versões fixadas e testes de regressão. Design tokens comuns e integrações opcionais por API.
- Um instalador idempotente; atualizações e rollback por módulo.
- APIs de terceiros não são hospedagem da aplicação e podem ter custos próprios.

## Organização do monorepo

```text
Suite-ImobOS/
  apps/
    studio/
    madison/
    dmflow/
    klead/
    oferta-ativa/
    core/
  packages/design-system/
  infrastructure/
  installer/
  docs/
  tests/
```

Os diretórios dos módulos contêm inicialmente apenas documentação de entrada, não código importado. A importação dos arquivos locais será realizada no Codex, após auditoria de direitos, segredos, dependências e histórico. O repositório está público; não publicar fontes privadas ou proprietárias sem autorização explícita e decisão sobre visibilidade.

A ordem de navegação é Conteúdo → Anúncios → Automação → CRM → Prospecção. A ordem técnica segue o roadmap (primeira adaptação: KLEAD).

## Documentação

| Documento | Conteúdo |
|---|---|
| [Guia de desenvolvimento](AGENTS.md) | Regras para agentes e colaboradores |
| [Visão e escopo](docs/visao-e-escopo.md) | Produto, requisitos, exclusões |
| [Arquitetura](docs/arquitetura.md) | Domínios, serviços, contratos e isolamento |
| [Inventário](docs/inventario.md) | Stack, dependências, lacunas e matriz |
| [Integrações](docs/integracoes.md) | Zernio, WhatsApp, SIP e IA |
| [Design system](docs/design-system.md) | Identidade, tokens e navegação |
| [Identidade e dados](docs/identidade-e-dados.md) | SSO, autorização e bancos |
| [Instalação](docs/instalacao.md) | Especificação do instalador |
| [Segurança e operação](docs/seguranca-e-operacao.md) | Segredos, observabilidade, backup |
| [Roadmap](docs/roadmap.md) | Fases e critérios de liberação |
| [Homologação](docs/homologacao.md) | Testes e critérios de aceite |
| [KLEAD](docs/modulos/klead.md) | Primeira ordem de trabalho |
| [Oferta Ativa](docs/modulos/oferta-ativa.md) | Plano de adaptação |
| [DMFlow](docs/modulos/dmflow.md) | Plano de adaptação |
| [Imob Ads](docs/modulos/imob-ads.md) | Plano de avaliação |
| [Imob Studio](docs/modulos/imob-studio.md) | Plano de descoberta |
| [Core](docs/modulos/core.md) | Dashboard e controle |
| [Decisões técnicas](docs/decisoes.md) | ADRs iniciais e pendências |
| [Distribuição e licenças](docs/distribuicao.md) | Build, versões e direitos |
| [Monorepo e importação](docs/monorepo.md) | Mapeamento e incorporação sem perda de dados |
| [Mapa de integrações](docs/mapa-integracoes.md) | APIs, eventos e viabilidade por módulo |
| [Design System — fundação](packages/design-system/README.md) | Tokens propostos e regras de adoção |

## Próximo passo

Auditar o KLEAD em modo leitura, registrar o mapa de dependências do disparo em massa e o contrato Zernio, e só então implementar em branch isolada após aprovação.

Não há comando de instalação publicado nesta fase. Nenhum segredo, dado de cliente ou credencial deve ser armazenado neste repositório.

---
ImobOS · Documentação inicial · Dezembro de 2026
