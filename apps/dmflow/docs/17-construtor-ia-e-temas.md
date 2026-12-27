# Construtor de fluxos com IA, roteador e aparência

## Como usar

1. Em Fluxos, abra **Criar com IA**.
2. Escolha OpenAI, Anthropic ou Gemini. Informe sua chave e use **Salvar chave**.
   A gravação é confirmada por releitura; **Verificar modelos** consulta o provedor separadamente.
   Escolha um dos quatro modelos do catálogo disponíveis
   para essa chave. Nenhum modelo alternativo é usado silenciosamente.
3. Descreva o fluxo e clique **Construir fluxo**. A tela acompanha geração,
   validação e salvamento reais. Pode fechar o formulário enquanto acompanha.
4. O fluxo abre no editor existente, com posições e conexões persistidas.
   Resumo, avisos e sugestão de gatilho ficam disponíveis para revisão.
5. Confira a lógica e as mensagens. Quando houver mídia, o bloco conectado
   mostra **Adicionar mídia**: escolha imagem, áudio ou vídeo depois da construção.
   A ausência de arquivo permite salvar o rascunho, mas bloqueia sua aprovação.
6. Use **Salvar e aprovar** para salvar a configuração revisada e validá-la
   na mesma solicitação. O painel separa problemas de lógica, mídia e recursos;
   a lista é recalculada sobre o fluxo salvo, sem repetir pendências antigas da IA.
7. Use **Conectar ao gatilho**. O formulário abre com o fluxo e a sugestão de
   tipo/palavra-chave preenchidos. Escolha a instância e, se necessário, o post.
   Nenhum gatilho é criado automaticamente por esse atalho.

Antes de criar/ativar a automação, o backend confere novamente o fluxo e o
status da instância selecionada. A validação técnica não comprova entrega real.
Use **Simular** para experimentar respostas sem enviar mensagens; integrações
mostram no canvas seus caminhos de sucesso e erro.

Exemplo: “Pergunte o nome e o interesse. Para orçamento, capture telefone e
serviço; para informações, envie uma explicação; para atendimento, peça que
descreva a dúvida. Aplique uma tag por interesse e encerre cada caminho.”

## Chaves e provedores

Chaves são guardadas no IndexedDB `dmflow-private-settings`, store `ai-keys`,
separadas por usuário, workspace e provedor. Remoção/substituição pelo formulário.
Não são sincronizadas com outros dispositivos. Scripts da própria origem podem
acessá-las; armazenamento local não é um cofre contra XSS. O backend recebe a
chave no header `X-Flow-AI-Key`, redigido nos logs, e não a persiste em banco,
configuração, solicitação ou relatório. Não usa query string com chave.
O provedor e o modelo selecionados são lembrados por usuário/workspace. O ícone
de chave em **Criar com IA** indica que há uma chave salva; o formulário informa
o provedor correspondente sem exibir novamente o segredo.

Não precisa configurar chave global de LLM na VPS. É necessário acesso HTTPS
do backend aos endpoints oficiais. O formulário informa chave ausente, acesso
negado, limite/saldo, modelo indisponível, recusa e resposta incompleta.

Catálogo de quatro modelos de texto por provedor, verificado em 02/11/2026:

- OpenAI: gpt-6.1-sol, gpt-6.1-terra, gpt-6-astra, gpt-6-luna.
- Anthropic: claude-fable-5-1, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5.
- Gemini: gemini-4-argon, gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite.

É um catálogo versionado, não uma descoberta automática de futuros lançamentos.
O endpoint de modelos de cada provedor confirma acesso com a chave antes da
geração. Modelos de imagem, áudio e tempo real ficam fora deste construtor.

Fontes oficiais consultadas:
[OpenAI modelos](https://developers.openai.com/api/docs/guides/latest-model),
[OpenAI saída estruturada](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses),
[Anthropic modelos](https://platform.claude.com/docs/en/models/overview),
[Anthropic JSON](https://platform.claude.com/docs/en/build-with-claude/structured-outputs),
[Gemini modelos](https://ai.google.dev/gemini-api/docs/models),
[Gemini JSON](https://ai.google.dev/gemini-api/docs/generate-content/structured-output).

## Contratos e limites

- Catálogo real inclui router, capture, tags, condições, mensagens, botões,
  mídia, espera, webhook e end. Sem blocos CRM, roleta ou atendimento por IA.
- OpenAI Responses/text.format json_schema, Anthropic Messages/output_config,
  Gemini generateContent/responseJsonSchema. Nenhuma ferramenta é oferecida.
- Descrição: 20–6000 caracteres. Até 60 blocos e 12.000 tokens por tentativa.
  Timeout de geração de 120s; consulta de modelos de 15s. Até 2 correções além
  da primeira tentativa. Resposta inválida não relaxa validação nem cria Flow.
- Máximo 10 solicitações por pessoa/workspace e 20 por workspace em 24h,
  até duas simultâneas. Reserva transacional com advisory lock PostgreSQL.
- Idempotência persistente por workspace/usuário/requestKey e hash do pedido.
  Retomar/repetir a mesma solicitação não cria outro fluxo. Após falha,
  **Nova solicitação** permite outra tentativa consciente. Crash/restart
  encerra solicitação antiga sem fluxo parcial; não reenvia automaticamente.
- Layout calculado no servidor. Modelo não determina coordenadas.
- URLs somente se fornecidas explicitamente; credenciais, mídias e links
  precisam ser escolhidos no editor, nunca inventados. Mídias são adicionadas
  após construir: não é necessário fornecer arquivo para gerar. Se uma integração
  for indispensável e faltar a URL, a IA deve pedir a informação. Erros de lógica
  entram no ciclo de correção; só a seleção de mídia pode ficar pendente na
  validação técnica da geração. Variáveis inventadas são recusadas.
- Draft bloqueado no CRUD de triggers, entrada e retomada do executor. Migração
  mantém fluxos antigos `ready`. Promoção explícita revalida recursos/workspace.
  Novas cópias incompletas de templates também nascem draft, preservando a proteção.
  Salvar alterações incompletas em um fluxo aprovado devolve seu estado a draft.
- Roteador avalia primeira correspondência em ordem, E/OU por rota, com destino
  padrão obrigatório. IDs das saídas sobrevivem a renomeação/reordenação.

## Aparência

Escolha Claro/Escuro/Sistema na barra lateral, Configurações ou editor.
A preferência usa `dmflow_theme` no localStorage; acompanha mudanças do sistema
quando selecionado. Inicialização antes da hidratação evita o flash de tema.
React Flow e previews usam as mesmas cores do painel.

## Publicação

Mídias: seleção local limitada a imagem 8 MB e áudio/vídeo 25 MB, com a mesma
validação na API e processamento. Não é necessário colar URL. Esses valores
substituem o limite inicial único de 20 MB.

Estas waves exigem a migração `20261102010000_flow_generation_drafts` antes das
novas imagens backend/worker/frontend. Backup prévio; testar promoção de draft,
catálogo/IndexedDB, tema e um fluxo com router após publicar. Nenhum gatilho
deve ser ativado para essa verificação. Produção atual: d96a922, publicada em
02/11/2026, com migração e verificações concluídas (relatório removido; consulte o histórico do Git).
Geração real com LLM continua dependendo da chave do usuário.
