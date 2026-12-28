<p align="center"><img src="docs/assets/banner.svg" alt="imobOS" width="100%"></p>

# imobOS

<p align="center">
  <a href="docs/guia-instalacao-novos-usuarios.md">
    <img src="docs/assets/btn-instalador.svg" alt="Guia Prático de Instalação · imobOS" width="360">
  </a>
</p>
<p align="center">
  <a href="docs/guia-instalacao-novos-usuarios.md"><strong>Abrir Guia de Instalação</strong></a> ·
  <a href="installer/README.md">Módulos do Instalador (MP-069–071)</a> ·
  <a href="docs/master-plan/execucao.md">Registro de Execução</a>
</p>

Suíte modular de aquisição, prospecção, atendimento e conversão de clientes para corretores de imóveis. **Idioma principal: português do Brasil (pt-BR).**

**Estado atual: monorepo importado (`apps/`), Design System v0.2 aplicado na suíte com dashboard raiz (`apps/core`), Zernio v2 integrado ao KLEAD (`ADR-021`/`ADR-023`), domínio oficial `imobos.win` (`ADR-022`), contratos OIDC (`MP-019`) e IA dinâmica (`MP-085`), e camadas `MP-069`–`MP-071` do instalador validadas offline. Deploy Docker Swarm e comando único final (`MP-072`) aguardam homologação na VPS limpa.**

Consulte a [revisão visual completa](docs/master-plan/review.html), os [onze capítulos](docs/master-plan/00-master-plan.md) e as [90 tarefas](docs/master-plan/08-execution-backlog.md). Ordem: Conteúdo → Anúncios → Automação → CRM → Prospecção. Execução exige autorização por tarefa. [Ferramentas selecionadas](docs/master-plan/review.html#tools): Gemini principal, OpenAI/Anthropic opcionais, catálogo dinâmico de modelos e Gmail com senha de aplicativo; Resend será retirado do alvo DMFlow.

Repositório oficial e único: [ricardosoli777/Suite-ImobOS](https://github.com/ricardosoli777/Suite-ImobOS). Monorepo modular com arquitetura, dependências, contêineres, serviços, dados e regras de cada aplicativo preservados. Repositórios de origem são referências de procedência.

## Módulos

| Módulo | Fonte local | Host proposto | Estado |
|---|---|---|---|
| KLEAD | KLEAD-main/KLEAD-main | crm.<domain> | Remover apenas disparos em massa e adicionar Zernio/Meta em frente separada; demais funções preservadas |
| Oferta Ativa | ofertaativa-main/ofertaativa-main | oa.<domain> | SQLite e telefonia preservados |
| DMFlow | DmFlow-main/DmFlow-main | dm.<domain> | Workspace npm existente preservado |
| Madison / Ads | madison-main/madison-main | ads.<domain> | Autenticação local precisa de adaptação segura para acesso público |
| Studio | volktra-editor-main, origem confirmada | studio.<domain> | Reutilizar motores em adaptação VPS/Linux/Docker Swarm |
| imobOS Core | Ausente | <domain> | Construção após autorização |
| Identidade | Ausente | auth.<domain> | Keycloak/OIDC propostos, sujeitos a aprovação e testes |

MailLead não faz parte do projeto.

## Entregas da Fase001

[Índice da auditoria](docs/fase-001/README.md) e [revisão histórica](docs/fase-001/review.html):

1. [Inventário dos aplicativos](docs/fase-001/01-application-inventory.md)
2. [Matriz de serviços/dependências](docs/fase-001/02-services-and-dependencies.md)
3. [Proposta de monorepo](docs/fase-001/03-monorepo-proposal.md)
4. [Riscos/incompatibilidades](docs/fase-001/04-risks-and-incompatibilities.md)
5. [Componentes ausentes](docs/fase-001/05-missing-components.md)
6. [Subplano de remoção de disparos KLEAD](docs/fase-001/06-klead-change-plan.md)
7. [Roadmap](docs/fase-001/07-implementation-roadmap.md)

Foram auditados3.505 arquivos originais,24 manifestos, requisitos Python, travamentos, contêineres, scripts e fluxos selecionados. Sem Git local ou dependências instaladas; commits/diferenças e comportamento operacional não estão comprovados. [Evidências e limites](docs/fase-001/evidencias/README.md).

## Arquitetura e governança

Um domínio raiz para a suíte completa: dashboard na raiz e módulos em subdomínios dessa mesma raiz. Uma VPS, com APIs externas permitidas e infraestrutura compartilhada somente quando compatível. Bancos/perfis separados; SQLite preservado. Imagens PG14/16/18 atuais diferem; PG18.7 comum é proposta com testes bloqueantes. Manter login/integrações até homologar substituição; aplicar tokens antes de reutilizar componentes incompatíveis.

Esta fase não reconstrói, atualiza dependências, move ou modifica regras dos aplicativos. Importação pública depende de direitos, histórico/origem e revisão de dados sensíveis. Não preparar todas as pastas para Git indiscriminadamente.

## Documentação

**[Guia Prático de Instalação (Novos Usuários)](docs/guia-instalacao-novos-usuarios.md)** · [Regras](AGENTS.md) · [Visão](docs/visao-e-escopo.md) · [Arquitetura](docs/arquitetura.md) · [Inventário](docs/inventario.md) · [Integrações](docs/integracoes.md) · [Design](docs/design-system.md) · [Identidade/dados](docs/identidade-e-dados.md) · [Instalador](docs/instalacao.md) · [Segurança/operação](docs/seguranca-e-operacao.md) · [Roadmap](docs/roadmap.md) · [Homologação](docs/homologacao.md) · [Decisões](docs/decisoes.md) · [Distribuição](docs/distribuicao.md).

Módulos: [KLEAD](docs/modulos/klead.md), [Oferta Ativa](docs/modulos/oferta-ativa.md), [DMFlow](docs/modulos/dmflow.md), [Madison](docs/modulos/imob-ads.md), [Studio](docs/modulos/imob-studio.md), [Core](docs/modulos/core.md).

## Origem e continuidade

Documentos oficiais da revisão inicial f3cfd695372854639c037abea214e86ec0e13ca2 preservados no [snapshot original](docs/fase-001/original-oficial/README.md). O plano também verificou os32 objetos da revisão49ead060c65d8682716732fd8cf2407927d6c9c5, incluindo Design System v0.2. Correções locais substituem a arquitetura anterior de múltiplos repositórios. [Conciliação](docs/fase-001/documentation-reconciliation.md).

Implementação aguarda Rica. Não há comando de instalação da suíte ou distribuição executável publicada. Arquivos históricos/fontes mantêm idioma original; a documentação principal do plano e a revisão estão em pt-BR.
