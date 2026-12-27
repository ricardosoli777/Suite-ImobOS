# SPEC — Roteador e criação de novos fluxos com IA

Data inicial: 2026-11-01. Atualização: 2026-11-02. Estado: implementada e testada;
homologação real/publicação das novas waves pendentes (ver docs/16).

Atualização: publicação d96a922 concluída por pedido explícito em 02/11/2026.
Evidências e limites da homologação atual em docs/18.
Origem: pedido explícito de Rica. Evidências em docs/16 e uso em docs/17.
Base consolidada antes da implementação: commit 3e8fbe8.
Plano: [waves e loops](15-roteador-ia-plano-waves.md).

## Alterações de escopo aprovadas durante a execução

Em 02/11, Rica determinou OpenAI, Anthropic e Gemini, quatro modelos recentes
de texto por provedor e chaves no IndexedDB. Essa instrução substitui a proposta
original de provedor único/chave exclusivamente no servidor. Não há persistência
das chaves no backend: cabeçalho HTTPS efêmero, redação de logs e chamadas somente
a endpoints fixos dos três provedores. IndexedDB separado por usuário/workspace;
não sincroniza entre dispositivos e não isola contra scripts na mesma origem.
Catálogo é versionado com data/fontes oficiais e disponibilidade conferida com a
chave. Não se promete descobrir automaticamente lançamentos futuros.

Rica também pediu escolher design claro/escuro. Wave 21C acrescenta Claro,
Escuro e Sistema sobre os tokens existentes, com preferência local e cobertura
do editor/preview, sem redesenhar telas nem modificar automações.

## Base existente e proteção do funcionamento atual

- main contém o editor React Flow, store Zustand e definição `{start,nodes}`.
  Nodes persistem id/type/position/propriedades, next, options[].next e
  thenNext/elseNext. A conversão fica em frontend/lib/flow-definition.ts.
- O executor consome NodeResult.nextNodeId/waitingForInput, recarrega contato
  e usa snapshot por execução. Handlers não devem criar outro executor.
- Condições usam packages/flow-core/src/rules.ts. O backend valida tipo,
  referências e ciclos em backend/src/routes/flows.ts. A validação atual aceita
  propriedades extras e precisa ser extraída/reforçada de forma compatível.
- Há 219 testes na etapa anterior. Testes do pipeline usam fronteiras externas
  controladas; conversores, MinIO QA e PostgreSQL QA foram verificados realmente.
  Isso não comprova envio de novas mídias no Instagram real ou deploy.
- Flow não possui estado de rascunho protegido no schema atual. É requisito
  implementar esse estado antes de permitir salvar pendências de geração.
- Não reverter as melhorias locais anteriores. Registrar commit-base antes
  do primeiro arquivo de implementação. Arquivos editados por terceiros durante
  o trabalho devem ser relidos e preservados.

## R1 — Contrato do roteador

```json
{
  "id": "route_interest",
  "type": "router",
  "label": "Interesse",
  "routes": [
    {
      "id": "budget_route",
      "name": "Orçamento",
      "mode": "and",
      "conditions": [{"field": "interest", "dataType": "text", "operator": "equals", "value": "orçamento", "caseSensitive": false}],
      "next": "ask_phone"
    }
  ],
  "defaultNext": "fallback",
  "position": {"x": 300, "y": 200}
}
```

Contratos a confirmar no loop inicial antes de codificar:
- routes é lista ordenada não vazia. Cada rota tem ID estável exclusivo dentro
  do bloco, nome, mode and/or, pelo menos uma condição completa e next válido.
- defaultNext obrigatório, inclusive quando aponta para end. IDs de rota não
  mudam ao renomear/reordenar. IDs de bloco únicos em todo o grafo.
- Primeira correspondência vence; só um next é retornado. Nenhum envio,
  paralelismo, distribuição aleatória ou atribuição comercial.
- Registrar selectedRouteId ou default no contexto/diagnóstico da etapa,
  sem registrar os valores pessoais usados na comparação.

## R2 — Semântica de condições

Reutilizar o avaliador compartilhado, com opções explícitas para novas regras.
Não mudar implicitamente igualdade, conversão ou case de condições antigas.

| Tipo | Operadores |
|---|---|
| text | equals, not_equals, contains, not_contains |
| number | equals, not_equals, gt, lt, gte, lte |
| field | empty, not_empty |
| tag | has_tag, not_has_tag |

- Ausente, null e string vazia/apenas espaços são vazios. empty retorna true;
  not_empty retorna false. Comparação de texto/número com vazio retorna false,
  inclusive not_equals/not_contains: ausência não deve qualificar por acidente.
- Texto: normalizar Unicode NFC; comparação case-insensitive por padrão nas
  regras novas, persistindo caseSensitive=false explicitamente. Não remover
  acentos. Definir e testar trim de espaços nas duas pontas.
- Número: aceitar número finito ou string decimal canônica não vazia;
  não converter booleano, array, objeto, NaN, Infinity ou moeda localizada
  implicitamente. A captura de moeda normaliza antes da comparação. Valor de
  configuração inválido é rejeitado; dado inválido do contato não corresponde.
- Tag: correspondência exata da tag armazenada; ausência de tags é lista vazia.
  Negação só inverte a presença; não há avaliação de código ou expressões.
- and exige todas; or exige ao menos uma; lista vazia inválida. Sem grupos
  aninhados nesta versão.

## R3 — Editor e persistência

- Paleta router; card com resumo e handles por rota e default destacado.
  sourceHandle usa ID de rota estável com prefixo reservado, não índice/nome.
- Inspector permite CRUD, subir/descer e configurar campo/tipo/operador/valor,
  and/or, destino e padrão. Usar mensagens de erro próximas da configuração.
- Conversão é bidirecional: routes[].next/defaultNext <-> edges com sourceHandle.
  Remover conexão apaga o destino persistido correspondente. Reconectar
  substitui apenas aquela saída; proibir duas arestas na mesma saída.
- Remover rota apaga apenas sua aresta; remover destino limpa referências das
  rotas afetadas. Renomear/reordenar conserva os handles e as conexões.
- Toda análise do grafo inclui rotas/padrão: referências, alcançabilidade e
  ciclos. Não afrouxar validação para aceitar router desconectado executável.

## A1 — Criar com IA

- Botão na lista de fluxos; instrução de tamanho limitado, estados gerando,
  validando, salvando, concluído ou erro. Abrir o editor existente ao concluir.
- Modelo recebe catálogo derivado dos blocos reais, contratos/operações,
  limitações e exemplos mínimos válidos. Router depende do aceite de R1–R3.
- Saída estruturada: nome, definição sem coordenadas, resumo, avisos,
  pendências e sugestão de gatilho opcional. Não extrair Markdown como mecanismo
  principal. Nenhuma ferramenta ou acesso de rede concedido ao modelo.
- Não enviar contatos, conversas ou segredos. Contas, posts, URLs, mídias,
  tokens, credenciais e integrações não são inventados. Só usar referências
  explicitamente autorizadas do workspace e revalidá-las no servidor.
- Catálogo reflete a versão realmente consolidada: inclui mídia por assetId;
  não inventar bloco KLEAD ou transferência autônoma. Se houver handoff por end
  já consolidado, descrever exatamente essa capacidade, sem ampliá-la.
- Gatilho é sugestão textual separada; não criar, associar ou ativar gatilhos.

## A2 — Backend, rascunho e consistência

- Rota autenticada OWNER/ADMIN e workspace validado. Adaptadores pequenos para
  OpenAI, Anthropic e Gemini (steering posterior de Rica). Documentação oficial
  conferida antes de escolher endpoints/modelos. Chaves no IndexedDB e somente
  em memória no backend durante a consulta, nunca no catálogo ou nos logs.
- Extrair serviço de criação e validação reutilizado pelas rotas normais e
  geração. Não chamar a própria API por HTTP.
- Validação estrutural e semântica compartilhada. IA não relaxa schema existente:
  tipos, campos, IDs, destinos, rotas, padrão, ciclos e recursos autorizados.
  Validação de alcançabilidade deve ter política compatível para legados.
- No máximo duas correções adicionais, com erros estruturados; persistir somente
  após resultado validado. Timeout/cancelamento/falha não criam Flow parcial.
- Introduzir estado draft/ready com migração default ready para legados; toda
  geração salva draft, com pendências/resumo persistidos. Draft é bloqueado na
  criação/troca/ativação de gatilho e na entrada do motor. A promoção a ready
  exige validação executável e resolução das pendências. Não interromper
  conversas antigas já em execução com snapshot válido.
- Idempotência persistida por workspace/usuário/requestKey e hash do pedido.
  Repetição retorna o mesmo fluxo ou estado; mesma chave com outro pedido dá
  conflito. Persistir Flow e conclusão da solicitação em transação curta.
- Timeout global, limite de saída, concorrência e cota de usuário/workspace
  reservada antes da chamada. Registrar duração/modelo/resultado/uso disponível,
  sem pedido integral nem segredos por padrão. Falta de chave gera erro claro.
- Layout determinístico de DAG com níveis/faixas e espaçamento; não substituir
  React Flow. Posicionamento é calculado uma vez e persistido. fitView inicial.
- Fluxo gerado não chama IA durante a execução; só utiliza os handlers existentes.

## Aceite obrigatório

Roteador: X/Y/Z/padrão; duas rotas compatíveis só executam a primeira; and/or;
vazio/null/ausente/número inválido/case; captura/tag seguida de router; saída
padrão obrigatória; renomear/reordenar/excluir/reconectar/salvar/recarregar;
rota removida não apaga outras conexões; fluxo antigo continua funcionando.

IA: pedido simples e X/Y/Z; schema inválido corrigido ou recusado após limite;
nenhum salvamento parcial em timeout; solicitação repetida sem duplicar; chave
ausente, cota e RBAC; referências de outro workspace recusadas; nenhum trigger
criado, nenhuma DM enviada; draft inexequível; posições/conexões/avisos
persistidos e abertos no editor. Usar provedor simulado nos testes.

## Fora do escopo e autorização

Sem reconstrução, CRM/KLEAD, roleta, novos canais, execução paralela, atendimento
autônomo ou edição de fluxos existentes por comando de IA. Não fazer deploy
nem enviar mensagens reais automaticamente. Este documento é planejamento;
implementação começará somente na etapa de trabalho seguinte.
