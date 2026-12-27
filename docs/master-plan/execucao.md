# Registro de execução do MP-1.1-pt-BR

O [plano aprovado](00-master-plan.md), a página e o backlog preservam a versão submetida à aprovação. Este registro indica o estado atual das tarefas.

| Tarefa | Estado atual | Evidência |
|---|---|---|
| MP-001 | Concluída. Rica aprovou o MP-1.1 e autorizou somente a MP-002, uma tarefa por vez. | Aprovação explícita na conversa. SHA-256 do [manifesto aprovado](_evidence/artifact-sha256.json) `9f0d8c1ca75de108701b3a384c2de24bae8ced281b084d462f1682c9f6bc4f19`. Os 12 artefatos, as cinco evidências do manifesto e 3.505 arquivos originais foram conferidos. |
| MP-002 | Auditoria executada. Autorização expressa registrada para distribuir o código próprio de KLEAD e Oferta Ativa no Suite-ImobOS, excluindo dados e credenciais de clientes. | [Relatório MP-002](mp-002-direitos-de-distribuicao.md), com a declaração do titular e as demais condições de distribuição. |
| MP-003 | Executada. Proveniência confirmada para os 3.505 arquivos. Três históricos completos e dois históricos preservados com lacuna em conteúdo não textual antigo. | [Relatório MP-003](mp-003-proveniencia.md), com referências, comparação e escopo dos bundles. |
| MP-004 | Executada com dados sintéticos no laboratório isolado `.local-mp004/`. Divergências e limites de ambiente Windows registrados sem editar aplicativos. | [Relatório MP-004](mp-004-testes-de-referencia.md) e [resultados por execução](_evidence/mp-004-resultados.json). |
| MP-005 | Executada e simulada em modo somente-leitura (`3.505/3.505` hashes intactos, `0` colisões, `0` órfãos, `8/8` bundles conferidos, `7` exclusões públicas após revisão do `.gitignore` interno do KLEAD na `MP-006` e `173` revisões mapeadas). | [Relatório MP-005](mp-005-mapa-de-importacao.md), [protocolo do monorepo](../monorepo.md), [mapa de importação](../../third-party/provenance/import-map.json) e [simulação](_evidence/mp-005-simulation.json). |
| MP-006 | Executada e replantada em fast-forward em `main` sobre `49ead06` (base `f1e599bd714a`, 5 commits individuais, `3.498` importados, `7` excluídos, `0` vazamentos, `3.505/3.505` originais intactos; push em `origin/main` público autorizado por Rica, sem `--force`). | [Relatório MP-006](mp-006-importacao-monorepo.md) e [verificação](_evidence/mp-006-verification.json). |
| MP-007 e seguintes | Aguardam autorização específica. | [Backlog do plano aprovado](08-execution-backlog.md). |
