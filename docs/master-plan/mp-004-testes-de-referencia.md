# MP-004 — Testes de referência dos aplicativos

Rica autorizou a execução da MP-004 com dados sintéticos. O laboratório `.local-mp004/` foi criado a partir dos 3.505 arquivos verificados, com ambientes Python, dependências Node, caches, arquivos temporários e logs próprios. O ambiente dos processos foi reconstruído a partir de uma lista de variáveis de sistema, sem carregar os ambientes dos aplicativos em produção. Os testes usaram fixtures existentes e nenhum banco ou conta real. As conexões Python e Node dos testes foram restringidas ao loopback pelo executor, além do isolamento da execução no host. A obtenção de dependências foi uma etapa separada.

## Como interpretar esta referência

O host disponível executa Windows e Node 24.13.0. O KLEAD backend usou Python 3.12.10 e o Oferta Ativa usou Python 3.11.15. Para o Oferta Ativa, a cópia de execução excluiu `uvloop` da lista de instalação no Windows e usou pytest 8.3.5 com pytest-asyncio 0.26.0, carregado explicitamente. Essa escolha do laboratório não altera a lista de dependências original. Docker, PostgreSQL, Redis e Asterisk da implantação Linux ficam fora desta execução. O instalador e as integrações que dependem desses serviços exigem uma referência adicional em ambiente apropriado.

- **KLEAD.** 499 testes de backend aprovados. Lint e build do frontend aprovados. Os testes do backend rodaram com mocks e sem PostgreSQL de produção.
- **Oferta Ativa.** 113 aprovados e um reprovado. `test_attendant_activity_snapshot_without_running_campaign` espera uma resposta sem o campo `campaign_status`, mas o backend inclui `campaign_status: null`. Divergência já presente na referência. Nenhum ajuste no teste ou no aplicativo.
- **DMFlow.** 431 testes aprovados e três reprovados no comando de referência. Os três são da suíte que aciona o instalador com dependências simuladas. O processo Git Bash retornou código Windows `0xC0000142` antes do resultado esperado. O cliente Prisma foi gerado e os pacotes internos foram compilados na cópia. A primeira compilação completa parou ao tentar obter Inter via `next/font/google` no modo offline.
- **Madison.** A entrada `pnpm test` selecionou zero workspaces no Windows. Por isso as suítes foram executadas diretamente por pacote com pnpm 12.29.0 e o lockfile original. Resultados por pacote e limitações estão na evidência abaixo. E2E com Docker permanece pendente.
- **Studio.** A suíte YouTube passou com 57 testes. O comando npm original passa nomes de diretórios ao Node e falhou nesse runtime. A execução foi repetida com os globs explícitos. O conjunto que inicializa a interface encontrou restrições de junção do Windows. Na repetição delimitada, o executor permitiu uma cópia local do `node_modules` da própria suíte quando a junção era recusada. Essa adaptação é exclusiva do laboratório.

## Evidências

- [Executor isolado](_evidence/run_baseline.py)
- [Resultados por execução](_evidence/mp-004-resultados.json)
- Logs brutos estão em `.local-mp004/`, fora da seleção pública. Os logs incluem saídas sintéticas, resultados intermediários de preparação e resultados por suíte.

A MP-004 executou a referência disponível. Os resultados negativos refletem tanto divergências observadas quanto limites do ambiente. Não foram usados para autorizar correções de código ou iniciar a MP-005.
