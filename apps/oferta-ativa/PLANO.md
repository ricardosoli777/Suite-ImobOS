# Oferta Ativa — Estado e próximos passos

Este arquivo registra apenas o estado atual e trabalho realmente pendente. O
histórico antigo de funcionalidades ainda “por construir” foi removido porque
já não representava o código.

## Entregue

- Campanhas com importação, controle, contatos, métricas e exportação.
- Reciclagem automática e manual de contatos.
- Superadmin, gerentes e posições de atendimento.
- Provisionamento WebRTC sem expor credenciais do trunk ao atendente.
- Discagem por Asterisk e distribuição por ARI/Stasis.
- Infraestrutura de AMD presente (módulo, configuração, campo e métricas),
  mas detecção desativada no dialplan por falsos positivos/`NOTSURE`.
- Persistência das tentativas e resultados em SQLite.
- Painel administrativo e tela dedicada `/atendimento`.
- Card de atividade sanitizado e separado do fluxo de chamadas.
- Limpeza diária, segura e auditada de bridges vazios.
- Firewall externo da Contabo configurado e validado com chamada real.
- Proteção da senha SIP na API e preservação do segredo ao salvar campo vazio.

## Validação já realizada em produção

- serviços backend e Asterisk convergidos;
- trunk registrado;
- posição WebRTC registrada;
- origem da chamada e `StasisStart`;
- convite ao atendente;
- bridge com os dois canais;
- áudio funcionando nos dois sentidos;
- encerramento persistido;
- zero canais restantes;
- retorno imediato do atendente para disponível;
- painel de atividade atualizado;
- operação mantida após ativação do firewall externo.

## Pendências prioritárias

1. Testar dois canais simultâneos na rede real da empresa.
2. Validar WebSocket, WebRTC e áudio atrás do firewall/proxy corporativo.
3. Implantar observação passiva das tentativas SIP antes de bloqueio automático.
4. Confirmar com a operadora todos os IPs de sinalização e mídia.
5. Migrar SSH administrativo para chave e revisar o uso direto de `root`.
6. Revisar rate limiting persistente e autorizações administrativas.
7. Tratar alterações de ARI, AMI e DTLS separadamente, sempre com rollback e
   chamada real de validação.

## Componentes blindados

Alterações de segurança ou interface não devem modificar conjuntamente:

- `backend/dialer.py`;
- `backend/router.py`;
- `asterisk/extensions.conf`;
- configuração SIP/RTP;
- comportamento de bridge e encerramento.

Quando uma mudança nesses componentes for necessária, ela deve ocorrer de forma
isolada, com backup, testes automatizados, deploy controlado e teste real.

## Plano prioritário — encerramento manual como caixa postal

**Status:** `IMPLEMENTADO LOCALMENTE — AGUARDA TESTE REAL E DEPLOY`

**Objetivo:** adicionar ao softphone do atendente um botão `Caixa postal` que
classifica a chamada atual antes de encerrá-la. A chamada não deve entrar em
`Atendidas`, o canal deve ser liberado normalmente e a campanha deve continuar
para o próximo contato conforme a cadência já existente.

Este recurso é uma classificação humana. Ele não ativa AMD, não tenta reconhecer
áudio automaticamente e não interfere no momento em que a mensagem é deixada.
O atendente continua responsável por aguardar o sinal, falar e clicar no botão.

### Comportamento esperado

1. O botão aparece habilitado somente durante uma chamada conectada.
2. Ao clicar, o frontend solicita ao backend a classificação da chamada atual
   daquele atendente como `caixa_postal`.
3. O backend valida a sessão, confirma que existe exatamente uma chamada ativa
   pertencente ao atendente e registra a intenção de encerramento.
4. Somente depois da confirmação do backend o softphone envia o desligamento.
5. Quando o evento normal de encerramento chegar, ele respeita a classificação
   previamente registrada e não a sobrescreve com `atendeu`.
6. O contato e a tentativa ficam com resultado `caixa_postal`, sem preencher
   `status_amd`, pois a decisão foi manual.
7. A liberação do atendente, canal, bridge e capacidade segue o encerramento
   normal já existente.
8. O discador recebe a mesma notificação de capacidade liberada e continua a
   campanha sem criar um caminho alternativo de discagem.

### Regras de segurança e consistência

- Um atendente só pode classificar a chamada ligada à sua própria sessão.
- O frontend não envia nem escolhe livremente `contact_id`, `campaign_id` ou
  canal; a identidade da chamada é resolvida e validada no backend.
- Clique duplo deve ser idempotente e produzir uma única classificação.
- Se a chamada terminar durante a requisição, o backend não pode alterar uma
  chamada diferente ou uma tentativa posterior do mesmo contato.
- Se a classificação falhar, exibir erro e manter disponível o botão normal de
  desligar; nunca informar `Caixa postal` sem confirmação do servidor.
- O encerramento normal continua registrando `atendeu` exatamente como hoje.
- `caixa_postal` não conta como conversa humana nas métricas de atendidas.
- A classificação manual não alimenta `status_amd` nem é apresentada como
  detecção automática.
- O contato classificado segue a política de reciclagem existente para caixa
  postal; não deve voltar imediatamente para a mesma campanha por conta própria.

### Escopo técnico previsto

- **Frontend:** adicionar o botão no softphone, estado desabilitado fora de
  chamada, proteção contra clique repetido e mensagem de erro.
- **API autenticada:** criar uma ação específica para classificar a chamada
  corrente do atendente, sem endpoint genérico para editar resultados.
- **Estado da chamada:** associar a disposição manual à tentativa/canal exatos,
  evitando depender somente de memória do navegador.
- **Finalização:** fazer o encerramento existente consultar a disposição
  registrada antes de aplicar o resultado padrão `atendeu`.
- **Relatórios:** apresentar `Caixa postal` separadamente e excluir esse
  resultado da contagem de conversas atendidas.
- **Auditoria:** registrar atendente, chamada, resultado e data/hora, sem gravar
  áudio novo nem informação sensível desnecessária.

Arquivos de telefonia e infraestrutura que permanecem fora do escopo:

- `backend/dialer.py`;
- `asterisk/extensions.conf`;
- `asterisk/amd.conf`;
- configuração SIP/PJSIP, RTP e trunk;
- criação e mistura de bridges;
- credenciais e limites de canais.

Uma alteração pontual na finalização do roteador pode ser necessária para
impedir que o evento `StasisEnd` sobrescreva `caixa_postal` com `atendeu`. Se
confirmada na auditoria, deve ser limitada à leitura da disposição persistida,
sem mudar seleção de agente, bridge, SIP ou comandos de encerramento.

### Plano de testes

1. **Chamada normal:** usar `Desligar`; permanece `atendeu` e as métricas atuais
   não mudam.
2. **Caixa postal:** clicar `Caixa postal`; chamada e contato recebem
   `caixa_postal`, nunca `atendeu`.
3. **Continuidade:** após o encerramento, atendente volta a `livre` e a campanha
   respeita o intervalo antes da próxima ligação.
4. **Autoria:** um atendente não consegue classificar a chamada de outro.
5. **Sem chamada:** endpoint e botão recusam a operação sem modificar o banco.
6. **Clique duplo:** duas solicitações geram um único resultado final.
7. **Corrida:** desligamento remoto simultâneo não altera outra chamada nem
   deixa tentativa aberta.
8. **Falha da API:** o frontend informa a falha e não exibe confirmação falsa.
9. **Duas campanhas:** classificar uma caixa postal não libera, encerra ou
   modifica a chamada da outra campanha.
10. **Relatórios:** `atendidas` e `caixa_postal` aparecem em contagens separadas.
11. **Regressão:** executar testes de campanhas, roteamento, relatórios, smoke,
    timing e recuperação antes do deploy.
12. **Produção controlada:** validar uma chamada humana e uma caixa postal,
    conferindo áudio, resultado, liberação e próxima chamada.

### Critérios de aceitação

- o botão nunca fica ativo sem chamada conectada;
- a confirmação do backend ocorre antes do desligamento solicitado pelo botão;
- nenhuma caixa postal manualmente marcada aparece como `atendeu`;
- chamadas normais permanecem com o comportamento atual;
- campanha, agente e tentativa corretos ficam vinculados ao resultado;
- atendente e capacidade são liberados normalmente;
- a próxima ligação respeita a cadência existente;
- nenhum arquivo/configuração de SIP, trunk, RTP, AMD ou dialplan é alterado;
- testes automatizados e teste real controlado são aprovados.

### Implantação e rollback

1. Executar testes locais e revisar o diff dos componentes blindados.
2. Criar imagem imutável sem sobrescrever a versão de produção.
3. Executar preflight com zero chamadas e campanhas em andamento.
4. Criar backup consistente do banco e implantar somente o backend/frontend.
5. Fazer um teste controlado e observar logs e resultados.
6. Em falha, restaurar a imagem anterior.

O rollback não deve apagar classificações já gravadas. A imagem anterior e o
backup do banco devem ser preservados até a validação final.

**Implementado localmente:** botão no softphone, API autenticada, disposição
persistente na tentativa, classificação final do contato, lista e exportação no
dashboard e métricas separadas. Não houve alteração em discagem, SIP, trunk,
RTP, dialplan ou criação de bridges.

**Próximo passo:** concluir a suíte automatizada em ambiente com as dependências
do backend e realizar teste visual antes de qualquer deploy.

## Plano de evolução — WhatsApp, qualificação e AMD (etapas 1 a 4)

Este plano registra somente preparação e implementação futura. Ele não autoriza
deploy nem alteração no fluxo existente de ligação, SIP, trunk, bridge ou
encerramento. Cada etapa exige auditoria, autorização, testes e rollback conforme
as regras de `MELHORIAS.md`.

### Princípios e limites

- Preservar `backend/dialer.py`, `backend/router.py`, `asterisk/extensions.conf`,
  configuração SIP/RTP, trunks e bridges nas etapas 1 e 2.
- Implantar recursos novos atrás de configuração/feature flag, desligados por
  padrão em produção.
- Nunca enviar WhatsApp sem consentimento e registrar data, origem e finalidade
  desse consentimento.
- Nunca interpretar `NOTSURE` como caixa postal. Na dúvida, preservar o fluxo
  humano atual.
- Não deixar mensagem em caixa postal nem ativar agente de voz nestas quatro
  etapas; esses itens dependem dos resultados da calibração.
- Segredos do Evolution Go ficam somente em variáveis/secret do ambiente e
  nunca no frontend, banco ou Git.

### Etapa 1 — Integração real com Evolution Go

**Status:** `PENDENTE`

**Objetivo:** substituir o uso exclusivo de `wa.me` por envio e recebimento
auditáveis pelo backend, mantendo o link externo como fallback.

**Escopo planejado:**

1. Auditar a versão e a instalação real do Evolution Go, URL interna, instância,
   autenticação, persistência, disponibilidade e procedimento de reconexão.
2. Criar um adaptador de provedor no backend, sem chamadas diretas do navegador
   para o Evolution Go, para permitir futura troca de fornecedor.
3. Implementar envio de texto inicialmente; mídia e documentos ficam para uma
   subetapa posterior.
4. Criar webhook autenticado para mensagens, conexão e recibos de
   envio/entrega/leitura, com deduplicação pelo ID externo.
5. Persistir conversas, mensagens, fila de saída e consentimentos vinculados a
   contato, campanha e corretor.
6. Evoluir a lateral existente para conversa real, estados de entrega, falha,
   nova tentativa e recebimento de respostas.
7. Manter `wa.me` disponível quando a instância estiver desconectada ou a API
   estiver indisponível.

**Modelo mínimo previsto:**

- `whatsapp_conversations`: contato, campanha, responsável e estado;
- `whatsapp_messages`: ID externo, direção, conteúdo, estado e datas;
- `whatsapp_outbox`: tentativas, próxima tentativa e erro sanitizado;
- `whatsapp_consents`: finalidade, origem, data, revogação e responsável.

**Critérios de aceitação:**

- nenhuma API key chega ao navegador ou aparece em logs/diffs;
- envio duplicado não ocorre mesmo com reentrega de webhook;
- enviado, entregue, lido e falhou são estados distintos e comprováveis;
- corretor enxerga somente conversas autorizadas para sua função;
- indisponibilidade do WhatsApp não interfere em campanhas ou chamadas;
- fallback por `wa.me` continua funcional;
- testes cobrem autorização, deduplicação, normalização de telefone,
  retentativa e webhook inválido.

**Rollback:** desligar a feature flag, retornar a interface ao `wa.me` e manter
as tabelas novas sem apagar mensagens ou consentimentos já registrados.

### Etapa 2 — Disposição pós-ligação e qualificação do lead

**Status:** `PENDENTE`

**Dependência:** etapa 1 validada quando houver envio automático; a qualificação
manual pode ser preparada isoladamente.

**Objetivo:** registrar o resultado comercial da conversa, o próximo passo e o
consentimento para WhatsApp sem confundir esses dados com o resultado técnico da
chamada.

**Escopo planejado:**

1. Criar disposição obrigatória após a conversa: interessado, interesse futuro,
   sem interesse, número errado, não contatar, retorno ou visita.
2. Criar pipeline: novo, tentando contato, contato realizado, qualificação,
   material enviado, retorno agendado, visita, proposta, convertido e perdido.
3. Registrar finalidade, região, tipo de imóvel, faixa de valor, financiamento,
   prazo, melhor horário, responsável e próxima ação.
4. Separar `resultado da chamada`, `estágio comercial` e `motivo de perda` em
   campos/tabelas diferentes.
5. Implementar pontuação explicável por regras configuráveis, guardando cada
   fator da nota; nenhuma decisão definitiva deve depender apenas da pontuação.
6. Permitir correção manual, histórico de mudanças e bloqueio imediato em
   `não contatar`.
7. Oferecer, quando houver consentimento, a ação explícita de enviar material
   pelo canal implantado na etapa 1.

**Critérios de aceitação:**

- uma chamada encerrada continua sendo finalizada mesmo se a tela de
  qualificação falhar;
- nenhuma disposição altera automaticamente SIP, discagem ou bridge;
- `não contatar` impede novas ações automáticas e fica auditado;
- gerente consegue filtrar funil, responsável, próximo passo e motivo de perda;
- pontuação apresenta os fatores que formaram a nota;
- testes cobrem permissões, transições, concorrência e preservação do
  histórico.

**Rollback:** desligar a nova tela e automações, preservar os dados comerciais
coletados e continuar usando os estados operacionais atuais.

### Etapa 3 — AMD somente em modo observação

**Status:** `PENDENTE`

**Dependência:** baseline de chamadas e aprovação específica para observar
áudio/sinalização. Esta etapa não autoriza reativar `AMD()` no caminho crítico.

**Objetivo:** medir caixa postal versus humano sem desligar, atrasar, desviar ou
deixar de entregar qualquer chamada ao corretor.

**Escopo planejado:**

1. Auditar amostras e logs reais para confirmar o problema de RTP inicial que
   motivou a desativação do AMD.
2. Escolher uma arquitetura passiva que receba cópia controlada do áudio ou
   telemetria, sem assumir o controle do canal.
3. Registrar por tentativa: classificação sugerida, confiança, causa, tempos de
   fala/silêncio, tempo até decisão, versão do detector e falhas.
4. Não preencher `status_amd` operacional como verdade confirmada; armazenar
   previsão e confirmação em campos distintos.
5. Exibir o resultado apenas em relatório de observação, sem reciclagem,
   desligamento, roteamento ou mensagem automática.
6. Coletar uma amostra representativa por operadora, DDD, horário e duração,
   respeitando retenção e acesso aos dados.

**Critérios de aceitação:**

- fluxo e tempo atuais de entrega ao corretor permanecem dentro do baseline;
- falha ou lentidão do observador não afeta a chamada;
- nenhuma chamada é encerrada ou reciclada por classificação passiva;
- previsão, confirmação humana e `desconhecido` permanecem distinguíveis;
- métricas mostram cobertura, latência e quantidade de resultados incertos;
- feature flag permite remoção imediata do observador.

**Rollback:** desligar e remover somente o observador/cópia de mídia, mantendo
intactos telefonia, chamadas e dados coletados para auditoria.

### Etapa 4 — Calibração e validação do AMD

**Status:** `PENDENTE`

**Dependência:** etapa 3 acumulou amostra suficiente sem impacto operacional.

**Objetivo:** medir a qualidade real da detecção e definir se ela está apta a
ser proposta futuramente para uso operacional.

**Escopo planejado:**

1. Adicionar confirmação simples pelo corretor: humano, caixa postal,
   atendimento eletrônico/URA, fax, incerto ou não foi possível confirmar.
2. Comparar previsão e confirmação em uma matriz de confusão.
3. Medir falso-máquina, falso-humano, precisão, cobertura, `NOTSURE` e latência
   por trunk/operadora/DDD e por versão de configuração.
4. Calibrar primeiro fora do caminho crítico, versionando parâmetros e mantendo
   grupos comparáveis; não substituir dados históricos.
5. Investigar separadamente beep/fim da saudação, sem reproduzir mensagem.
6. Produzir relatório final com limites, segmentos inadequados, impacto estimado
   e decisão `APTO`, `APTO COM RESSALVAS` ou `NÃO APTO`.

**Critérios mínimos para recomendar uma etapa operacional futura:**

- zero impacto comprovado sobre entrega, áudio e encerramento das chamadas;
- taxa de falso-máquina dentro de limite previamente aprovado pelo proprietário;
- `NOTSURE`, baixa confiança e falha sempre tratados como humano;
- amostra documentada e representativa, sem escolher apenas casos favoráveis;
- possibilidade de desligamento imediato e retorno ao comportamento atual;
- aprovação humana expressa do relatório antes de qualquer automação.

**Saída da etapa:** somente um relatório e uma recomendação. Deixar mensagem
na caixa postal e agente de voz ficam fora do escopo e exigem um novo plano e
uma nova autorização.

**Rollback:** restaurar a configuração passiva anterior ou desligar o observador;
não há mudança operacional de chamadas para reverter nesta etapa.

## Critério de prontidão

Uma versão é considerada pronta quando:

- testes automatizados passam;
- nenhum segredo real aparece no diff;
- serviços ficam `1/1`;
- trunk e atendentes registram;
- duas chamadas simultâneas são testadas;
- áudio funciona nos dois sentidos;
- chamadas finalizam sem canais abertos;
- atendentes retornam a disponível;
- rollback está documentado e testável.
