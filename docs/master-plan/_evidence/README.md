# Evidências do plano mestre

Estado: documentação / MP-1.0-pt-BR / 26/12/2026. Idioma principal: português do Brasil.

- `official-source.json`:32 objetos oficiais da revisão49ead060c65d8682716732fd8cf2407927d6c9c5, incluindo a fundação Design System existente; identidades Git recalculadas. Fontes mantêm idioma original.
- `prior-active-documentation.json`: documentação anterior à consolidação; snapshots históricos da Fase001 preservados.
- `language-revision-before-pt-BR.json`: versão anterior à localização, sem excluir histórico. A correção de idioma foi solicitada explicitamente por Rica.
- `project-language.json`: requisito pt-BR para interface, navegação, mensagens, documentação e entregas; sem editar aplicativos agora.
- `screens.json`, `components.json`, `inline-components.json`:85 visões,262 unidades e793 funções candidatas estáticas, sem comprovar execução ou unicidade de widgets.
- `backlog.json`:84 contratos; chaves técnicas preservadas, descrições em português e execução pendente. Capítulo08 e HTML refletem esse catálogo.
- `preview-tokens.json`: conteúdo v0.2 extraído da fonte oficial, sem nova fundação ou alteração de paleta.
- `verification.json`: hashes originais/oficiais, contratos/dependências, links, sintaxe JavaScript, contraste selecionado e verificação de idioma; limites de navegador/operação explícitos.
- `artifact-sha256.json`: hashes atuais dos12 entregáveis, ainda sem aprovação. `artifact-sha256-before-pt-BR.json` preserva a revisão anterior.
- `render_review.py`: gera HTML offline sem importar aplicativos ou acessar rede. `review-script-0.js` é extraído somente para conferir sintaxe.
- `verify_plan.py`: valida documentação e hashes, sem executar código dos aplicativos.
- `consolidate_documentation.py`: registro da consolidação; verifica passagens anteriores e não deve ser repetido após consolidação.
- `localize_pt_br.py`, `localize_chapters_pt_br.py`, `localize_backlog_pt_br.py`, `localize_review_pt_br.py`, `project_language_pt_br.py`: registros das operações documentais de localização; não são instaladores nem alterações de produto.

O HTML funciona sem rede, servidor ou dependências instaladas. O navegador integrado não alcançou o host de prévia e bloqueou protocolo file; não houve contorno ou nova tentativa. Revisão visual de Rica permanece pendente pelo arquivo entregue. Não foram iniciados testes funcionais, migrações ou implementação de aplicativos. IDs, caminhos, dependências e contratos técnicos foram preservados.

## Complemento MP-1.1 — ferramentas e decisões de Rica

`before-tool-selection.json` preserva o plano anterior. `tool-selection.json` registra21 escolhas funcionais, fontes primárias e entradas operacionais pendentes. `tool-selection-impact.json` contém89 arquivos candidatos à revisão, sem alterar fontes. `execution-order.json` registra ordem topológica das90 tarefas (83 obrigatórias,6 opcionais,1 futura), incluindo MP-085–090. `close_tool_decisions.py` registra a consolidação documental executada uma vez; `render_backlog.py` regenera os contratos sem renumerar IDs. Não executar scripts históricos de tradução sobre o plano novo, pois representam versões anteriores.
