"""Registra a preferência explícita de idioma na documentação do projeto."""
from pathlib import Path
import json
from datetime import datetime,timezone

repo=Path(__file__).resolve().parents[3]
(repo/'AGENTS.md').write_text('''# imobOS — protocolo de desenvolvimento

As instruções da sessão, de Rica e do ambiente global têm precedência. **O idioma principal deste projeto é português do Brasil (pt-BR)**: comunicação, interface, documentação, planos e novos artefatos do imobOS. A instrução explícita de Rica substitui a preferência anterior por documentos em inglês neste projeto. Preservar citações, identificadores, caminhos, comandos e nomes de APIs. O agente principal assume o trabalho completo; subagentes somente com pedido ou autorização explícita de Rica.

## Missão

Integrar aplicativos existentes em um monorepo modular: https://github.com/ricardosoli777/Suite-ImobOS. Preservar arquitetura, regras, arquivos, dependências, arquivos de travamento, ambientes, contêineres, serviços e bancos independentes. Repositórios de origem servem à procedência, sem se tornarem outros repositórios oficiais. MailLead está fora do escopo.

## Autorização atual

O pedido do plano mestre autoriza consolidação, planejamento e documentação local, incluindo localização pt-BR. Não editar código/configuração de aplicativos, mover pastas, instalar dependências, executar migrações, inicializar/importar Git, compilar/implantar aplicativos, acessar produção ou publicar código. Buscar material ausente apenas em origem confirmada, sem sobrescrever existentes e respeitando direitos.

Ler [README](README.md), [decisões](docs/decisoes.md), [roadmap](docs/roadmap.md), [inventário](docs/inventario.md), [Fase001](docs/fase-001/README.md) e instruções pertinentes do módulo antes de propor implementação.

## Regras inegociáveis

1. Auditar código, manifestos, schemas/migrações, serviços, portas, APIs/webhooks, autenticação, tarefas, licenças/mídias e histórico antes de alterar; registrar caminhos e identidades verificadas.
2. Preservar alterações locais, dados e históricos. Sem exclusão, push forçado, sobrescrita de configuração ou retirada de .git antes de preservar/verificar histórico.
3. Não reconstruir aplicativos, mudar regras sem aprovação, atualizar dependências indiscriminadamente ou fundir bancos.
4. Compartilhar infraestrutura compatível. PG14/16/18 são achados atuais; objetivo é uma imagem/tag/digest comum com bancos/perfis separados e adaptação sem perda homologada. Não executar migrações nesta fase.
5. Um domínio raiz para a suíte, dashboard na raiz e módulos em subdomínios dessa mesma raiz, uma VPS com Docker Swarm e instalador único. Sem compra de domínio por módulo. APIs externas usam contas autorizadas.
6. Preservar autenticação/integrações atuais até homologar substituição e reversão.
7. Não publicar credenciais, .env real, clientes, código privado/terceiros não autorizado ou operação confidencial. Repositório público não comprova direito de distribuição.
8. Separar mudanças de negócio, visual, autenticação e dados. Adaptadores mínimos, escopo delimitado, testes relevantes e reversão explícita.
9. Manter dependências/arquivos de travamento de cada módulo. Fixar versões/digests dos artefatos aprovados, sem latest mutável.
10. Remover somente disparos em massa do KLEAD, preservando SDR, IA, respostas, roleta e demais comportamentos. O pedido atual inclui Zernio/Meta/formulários em frente obrigatória separada. OIDC/infra/visual têm tarefas próprias. Sem mudar primeiro contato, CRM, cobrança ou políticas SDR. Preservar aprovação humana no Madison.
11. Identificar hipóteses, evidências pendentes e limitações. Auditoria estática não comprova testes operacionais ou instalação homologada.

Consultar [plano mestre](docs/master-plan/00-master-plan.md) e [contratos das tarefas](docs/master-plan/08-execution-backlog.md). Aprovar o plano é diferente de autorizar execução de cada tarefa.

## Implementação após autorização

Preservar históricos verificados e diferenças locais antes de importar. Usar método aprovado, branch isolada, mudanças revisáveis e testes/compilações por módulo. Verificações da raiz complementam testes existentes. Conferir AGENTS/CLAUDE locais, sem tratar o layout antigo de repositórios como arquitetura atual.

Autorizar um módulo não autoriza publicação, implantação, uso de segredos ou gastos. Concluir preparação reversível autorizada antes de solicitar decisão material restante.

## Conclusão de uma versão futura

Testes/instalação/restauração/reversão com evidência, dados/comportamentos preservados, direitos liberados, nenhum segredo preparado para Git e documentação de versões/compatibilidade/operação/riscos. A fase atual entrega diagnóstico e planejamento, sem implementação.
''',encoding='utf-8')

(repo/'README.md').write_text('''<p align="center"><img src="docs/assets/banner.svg" alt="imobOS" width="100%"></p>

# imobOS

Suíte modular de aquisição, prospecção, atendimento e conversão de clientes para corretores de imóveis. **Idioma principal: português do Brasil (pt-BR).**

**Estado: auditoria estática concluída e plano MP-1.0-pt-BR submetido à aprovação. Integração dos aplicativos e instalador único ainda não implementados ou homologados.**

Consulte a [revisão visual completa](docs/master-plan/review.html), os [onze capítulos](docs/master-plan/00-master-plan.md) e as [84 tarefas](docs/master-plan/08-execution-backlog.md). Ordem: Conteúdo → Anúncios → Automação → CRM → Prospecção. Execução exige autorização por tarefa.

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

[Regras](AGENTS.md) · [Visão](docs/visao-e-escopo.md) · [Arquitetura](docs/arquitetura.md) · [Inventário](docs/inventario.md) · [Integrações](docs/integracoes.md) · [Design](docs/design-system.md) · [Identidade/dados](docs/identidade-e-dados.md) · [Instalador](docs/instalacao.md) · [Segurança/operação](docs/seguranca-e-operacao.md) · [Roadmap](docs/roadmap.md) · [Homologação](docs/homologacao.md) · [Decisões](docs/decisoes.md) · [Distribuição](docs/distribuicao.md).

Módulos: [KLEAD](docs/modulos/klead.md), [Oferta Ativa](docs/modulos/oferta-ativa.md), [DMFlow](docs/modulos/dmflow.md), [Madison](docs/modulos/imob-ads.md), [Studio](docs/modulos/imob-studio.md), [Core](docs/modulos/core.md).

## Origem e continuidade

Documentos oficiais da revisão inicial f3cfd695372854639c037abea214e86ec0e13ca2 preservados no [snapshot original](docs/fase-001/original-oficial/README.md). O plano também verificou os32 objetos da revisão49ead060c65d8682716732fd8cf2407927d6c9c5, incluindo Design System v0.2. Correções locais substituem a arquitetura anterior de múltiplos repositórios. [Conciliação](docs/fase-001/documentation-reconciliation.md).

Implementação aguarda Rica. Não há comando de instalação da suíte ou distribuição executável publicada. Arquivos históricos/fontes mantêm idioma original; a documentação principal do plano e a revisão estão em pt-BR.
''',encoding='utf-8')

p=repo/'docs/decisoes.md';s=p.read_text('utf-8');s+='\n## ADR-019 — idioma principal (26/12/2026)\n\nDecisão explícita de Rica: “idioma principal portugues.br”. O imobOS adota português do Brasil (`pt-BR`) como idioma principal de interface, navegação, mensagens, documentação, planejamento e entregas. Aplica-se ao projeto, substituindo a preferência anterior por documentos em inglês. Identificadores/caminhos/APIs/fontes históricas mantêm grafia original. Atualização documental não autoriza editar aplicativos. Outros idiomas são opcionais futuros. Plano/revisão localizados em MP-1.0-pt-BR; execução continua por autorização individual.\n';p.write_text(s,encoding='utf-8')

(repo/'docs/master-plan/_evidence/project-language.json').write_text(json.dumps({'updatedAt':datetime.now(timezone.utc).isoformat(),'primaryLanguage':'pt-BR','source':'Instrução explícita de Rica: idioma principal portugues.br','scope':['interface','navegação','mensagens','documentação','planejamento','entregas'],'preserved':['identificadores','caminhos','variáveis','nomes de APIs','fontes e citações originais'],'applicationImplementation':'NÃO INICIADA; somente documentação autorizada','otherLanguages':'OPCIONAIS FUTUROS'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Idioma pt-BR registrado no README, AGENTS, decisões e plano.')
