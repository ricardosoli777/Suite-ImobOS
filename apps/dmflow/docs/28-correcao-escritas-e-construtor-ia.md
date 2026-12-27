# Escritas do painel e construtor IA — 03/11/2026

## Problema e causa

Rica relatou falha ao excluir contatos/conversas e salvar fluxos. Na produção, o preflight CORS respondia `Access-Control-Allow-Methods: GET,HEAD,POST`. Isso impede o navegador de enviar DELETE, PUT e PATCH, embora OPTIONS retorne 204 e GET funcione. A configuração padrão do @fastify/cors instalado não inclui esses métodos.

Correção: métodos explícitos em `backend/src/lib/cors-options.ts`, usados pelo servidor e por testes de preflight com os cabeçalhos de autenticação/workspace. O cliente só declara Content-Type JSON quando envia corpo.

## Experiência aprovada pelo usuário

- Construir fluxo com IA, revisar conteúdo e caminhos, adicionar mídias/URLs, renomear e salvar/aprovar.
- Conectar gatilhos fica fora dessa experiência: removidos o botão e a sugestão da revisão. A tela de Triggers continua disponível separadamente.
- Campo de nome identificado no editor.
- Microfone permanece em ditado durante pausas, reinicia o reconhecimento quando o navegador encerra uma sessão, e envia o texto acumulado apenas no segundo clique, após o último resultado. Fechar o modal cancela o envio. Falha de permissão/dispositivo continua sendo apresentada.

## Validação

- Backend: 164 testes aprovados, incluindo DELETE/PUT/PATCH no preflight.
- Integração: 101 testes aprovados, incluindo ditado com pausa, resultado final e envio único.
- Frontend: build e lint aprovados, aviso preexistente de img na navegação lateral.
- VPS: script `scripts/qa_contact_flow_writes.cjs` criou workspace e usuário temporários, salvou/renomeou/aprovou fluxo, editou contato e excluiu contato com mensagem, execução e etapa; excluiu o fluxo. Todas as respostas esperadas; limpeza concluída. Nenhuma mensagem enviada nem dado real excluído.
- O teste direto interno valida as rotas; a prova de CORS público precisa ser repetida após o rollout.

## Revisão do ditado — mesma data

Rica refinou o comportamento: o segundo clique encerra o ditado e disponibiliza o texto para conferência e edição. Gerar o fluxo exige clique separado em Construir fluxo. Esta decisão substitui o envio automático descrito acima. Teste de regressão confirma pausa sem encerrar, resultado final preservado, ausência de envio ao parar e geração com o texto revisado somente após clique explícito.

Também pediu salvar a estrutura mesmo sem mídias ou URLs, incluindo WhatsApp. A ação da revisão passou de Salvar e aprovar para Salvar fluxo: persiste o rascunho sem exigir prontidão para execução. Pendências continuam visíveis para preenchimento posterior. O backend já permite esse salvamento; um novo teste cobre imagem, áudio, vídeo, botão WhatsApp e webhook sem recursos preenchidos. A aprovação para ativação continua sendo uma validação separada.
