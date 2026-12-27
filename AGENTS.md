# imobOS — protocolo de desenvolvimento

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
