# Guia do Painel Admin — Oferta Ativa

Este guia descreve o painel atual. Ele não contém nomes, e-mails, senhas ou
credenciais reais.

## Acesso

Abra `https://ofertaativa.arkitekt.space/` e clique em **Área administrativa**.

- Superadmin entra com e-mail e senha.
- Gerente entra na aba correspondente.
- As sessões são mantidas em cookie `HttpOnly` e validadas no backend.
- Credenciais do superadmin são semeadas no primeiro boot e depois permanecem
  no banco.

## Atendentes e gerentes

Na área administrativa é possível:

- criar uma posição de atendimento e obter sua chave de ativação;
- criar gerentes;
- renovar a chave de uma posição;
- redefinir senha quando aplicável;
- editar, ativar ou remover cadastros;
- definir quantos atendentes podem participar da distribuição.

Uma posição recebe uma extensão interna no padrão `agentN`. Esse identificador
é técnico e não substitui o nome exibido no painel.

## Tronco SIP

Somente o superadmin acessa as configurações do tronco:

| Campo | Finalidade |
|---|---|
| Host SIP | servidor fornecido pela operadora |
| Usuário SIP | conta de registro |
| Senha SIP | segredo da conta |
| Caller ID | DID apresentado nas chamadas |
| Formato de discagem | regra compatível com a operadora |
| DDD local | usado quando o formato exige |
| Canais do trunk | limite contratado de simultaneidade |

Ao abrir as configurações, a senha armazenada não é exibida. Deixar o campo
vazio preserva a senha atual; digitar uma nova senha substitui o segredo.

Salvar configurações pode recarregar o PJSIP quando a configuração efetiva do
tronco muda. Não altere host, usuário, senha, formato ou canais durante uma
campanha.

## Campanhas

O painel permite:

- importar CSV, TXT ou XLSX;
- criar, renomear, iniciar, pausar, parar e excluir campanhas;
- adicionar ou limpar contatos;
- acompanhar progresso e métricas;
- visualizar chamadas em andamento;
- consultar não atendidos e descartados;
- reciclar contatos conforme limite e cooldown;
- exportar resultados em CSV.

O número de atendentes ativos deve respeitar o total de posições disponíveis e
o limite de canais simultâneos contratado no trunk.

## Teste do tronco

Use a chamada de teste somente quando não houver campanha em andamento.
Confirme:

1. trunk registrado;
2. chamada originada;
3. atendimento;
4. áudio nos dois sentidos;
5. encerramento sem canal preso.

## Tela do atendente

O atendente abre `https://ofertaativa.arkitekt.space/atendimento`, seleciona a
posição liberada e informa a chave de ativação. O backend provisiona a sessão
WebRTC; o atendente não configura credenciais SIP manualmente.

Estados principais:

- **Disponível** — posição registrada e livre;
- **Em atendimento** — chamada conectada.

O card externo “Chamadas sendo realizadas” exibe no máximo dois telefones
mascarados e os totais de realizadas e atendidas. Ele é somente informativo e
não participa da escolha do atendente nem da execução da chamada.

## Limpeza automática de bridges

O superadmin visualiza:

- próxima execução;
- status da última execução;
- quantidade encontrada, elegível e removida;
- motivo de eventual aborto seguro.

O job diário não encerra bridges ativos. Se houver qualquer atividade de
campanha ou telefonia, a execução é abortada e registrada.

## Boas práticas

- Não compartilhe credenciais administrativas.
- Não cole senhas ou tokens em documentação, issues ou commits.
- Não altere o trunk durante campanhas.
- Não reinicie o Asterisk como etapa comum de deploy.
- Antes de qualquer manutenção, confirme zero chamadas e zero campanhas ativas.
- Após alteração de telefonia, faça chamada real e valide áudio bidirecional.
