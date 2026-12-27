# Plano — Roteador e criação de fluxos com IA

Data: 2026-11-01. Atualização: 2026-11-02. Estado: 18A–19B concluídas;
20A–21C implementadas e verificadas automaticamente. Homologação real de LLMs,
novas telas/temas e envio Follow Gate após reparo permanece explicitamente pendente.

Atualização de publicação: autorizado e concluído deploy d96a922 em 02/11/2026.
Temas, formulário IA e editor/preview conferidos no navegador; uploads, drafts
e persistência do router conferidos na API publicada. Rica já confirmou teste
real do Follow Gate após reparo. Geração real com LLM depende de chave do usuário.
Evidências em docs/18. Não há novos recursos pendentes de publicação desta entrega.
Contrato: [SPEC](14-roteador-ia-spec.md).

## Loop obrigatório antes e durante cada wave

1. Inspecionar novamente branch, status, diffs e arquivos realmente existentes.
   Ler instruções aplicáveis e identificar o padrão mais próximo já implementado.
2. Confirmar requisito da SPEC, contratos afetados, baseline e risco de regressão.
3. Escrever cenário de aceite/regressão relevante antes da implementação.
4. Implementar a menor mudança compatível, preservando o restante.
5. Executar testes da wave; corrigir e repetir o loop até passarem.
6. Rodar regressões afetadas, tipos, lint e build quando houver mudança estrutural.
7. Registrar o que foi testado, o que é mock, o que é verificação real e pendências.
8. Commit por entrega verificável. Não declarar wave pronta por existir código.
   Falha no aceite bloqueia a próxima wave dependente; não relaxar a SPEC.

## Waves e arquivos previstos (confirmar antes de editar)

| Wave | Entrega | Arquivos/áreas principais | Gate de saída |
|---|---|---|---|
| 18A — consolidar base | Commit/push da etapa anterior, conferir CI e registrar pendências de homologação | docs/13, workspaces existentes, GitHub CI | 219 testes da base, build/lint; sem anunciar deploy ou entrega real de mídia |
| 18B — contrato router | Tipos, regras e validação compartilhada; fixtures X/Y/Z/default | packages/flow-core, backend/src/routes/flows.ts ou serviço extraído, tests | IDs/operadores/tipos completos; default/rotas obrigatórios; referências/ciclos; legados sem regressão |
| 18C — execução router | Handler único, primeira correspondência e diagnóstico por rota | worker/src/engine/node-handlers.ts, executor.ts, testes worker | X/Y/Z/default/E-OU/vazios/número inválido, dados após captura/tag; zero envios pelo router |
| 19A — editor router | Paleta, handles estáveis, inspector e store | node-palette.tsx, flow-node.tsx, node-inspector.tsx ou router-inspector dedicado, flow-editor.store.ts | CRUD/reordenação sem troca de conexão; reconectar/excluir afeta apenas a saída correta |
| 19B — persistência e compatibilidade | Conversão bidirecional, diagnóstico e simulação do router | frontend/lib/flow-definition.ts, flow-simulator.ts, testes de persistência | Ida/volta mantém IDs/posições/conexões; remoções não ressuscitam destinos; fluxos antigos passam |
| 20A — catálogo e draft | Catálogo de recursos reais, validação/serviço de criação e draft protegido | backend/src/lib ou services/flows, routes/flows.ts, schema/migrations, triggers.ts, entrada worker | Draft não é executado/ativado; migração preserva legados; nenhum recurso inventado |
| 20B — provedor e geração | Camada de provedor único, saída estruturada, correção limitada, cota/idempotência | backend/services/flow-generation, rota autenticada, env, schema/migrations e testes | Mock válido/inválido/timeout/sem chave/repetição/RBAC/isolamento; zero registros parciais |
| 21A — Criar com IA | Formulário, progresso real, resumo/pendências e abertura do editor | frontend/app/(dashboard)/flows, API client, componente de geração, layout | Gerar/validar/salvar/concluir/erro; repetição sem duplicar; conexões/posições persistidas |
| 21B — regressão completa | Integração normal e IA, docs e exemplos | tests, suites dos workspaces, documentação | Matriz completa abaixo, build/lint, plano de migração e relatório final; sem deploy automático |
| 21C — aparência | Claro/Escuro/Sistema usando tokens existentes | theme-picker, globals, layout, sidebar/settings/editor | Preferência local, sistema reativo, editor/preview legíveis; sem alteração no motor |

A numeração continua as waves anteriores sem reaproveitar as de CRM adiadas.
Roteador deve concluir 18B–19B antes de qualquer geração que o ofereça à IA.

## Matriz de fluxos a testar

| Fluxo | Evidência exigida |
|---|---|
| Legado Mensagem → Fim | Mesmo conteúdo, next e resultado anteriores |
| Comentário → texto → resposta → Follow Gate | Abertura continua sem botões; confirmação necessária; sem mensagem real no teste |
| Captura → Router X/Y/Z/default | Resposta recém-salva define somente o caminho correto |
| Tag → Router E/OU | Tags atuais visíveis e ordem respeitada |
| Router com duas regras verdadeiras | Só a primeira rota é executada |
| Router após reordenar/renomear | Mesmo ID de saída, mesmo destino vinculado |
| Remover rota/edge/destino | Apenas referência correspondente é limpa e erro executável é mostrado |
| Salvar → recarregar → executar | Grafo e posições persistidos correspondem ao contrato do motor |
| IA simples/X-Y-Z | Provedor mock produz draft válido, layout e resumo persistidos |
| IA com recurso externo incompleto | Pergunta objetiva ou draft bloqueado com pendência explícita |
| IA inválida/timeout | Até duas correções adicionais, sem Flow parcial |
| IA repetida/concorrente | Uma solicitação e no máximo um fluxo persistido |
| IA/outro workspace/sem permissão | Rejeição sem acessar segredos/recursos externos alheios |
| Draft em trigger/motor | Não ativa gatilho nem envia; legados ready continuam |

## Entrega e rastreabilidade

- Preservar a implementação anterior em commit próprio antes de novos recursos.
- Manter SPEC e relatório por wave com arquivos, aceites e comandos/resultados.
- Testes de provedor usam respostas simuladas. Teste real de IA somente se
  houver configuração autorizada, sem dados pessoais e sem ativar automação.
- Consultar documentação oficial vigente do provedor escolhido na Wave 20B.
- Ao final, documentar variáveis de servidor, modelo/limites, exemplo de pedido,
  configurações pendentes e evidência de persistência do editor/geração.
- Deploy e envios reais não estão autorizados por este plano.

## Steering durante a execução

- Rica autorizou commit/push/deploy das correções de triggers e previews antes
  de continuar Router/IA. Concluído em 9293e7c, conferido no navegador real.
  Essa publicação não inclui automaticamente as waves seguintes.
- Provedor único substituído por OpenAI/Anthropic/Gemini e quatro modelos
  recentes de texto de cada. Chaves no IndexedDB por determinação explícita,
  enviadas ao backend apenas em memória durante geração/verificação.
- Adicionada wave 21C para escolher tema. CRM permanece adiado.

## Estado inicial

- Inspeção executada: branch main; alterações locais da etapa anterior
  preservadas e consolidadas no commit 3e8fbe8; nenhum código router/IA implementado.
- Base funcional do editor/motor descrita na SPEC a partir dos arquivos reais.
- Etapa anterior: validação técnica aprovada; homologação de mídia no Instagram
  real, imagens Docker desta revisão e publicação continuam separadas/pendentes.
- Próxima ação após commit/push e CI: iniciar a Wave 18B com revisão do avaliador
  e testes, sem modificar comportamento de fluxos antigos.
