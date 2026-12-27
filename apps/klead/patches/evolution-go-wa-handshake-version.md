# Evolution GO — versão do handshake WhatsApp

Correção de 2026-11-08, baseada na revisão
`3a2dcc79d5a57c4f4c759420a7dfc85dec818e15` (PR145).

## Problema e correção

O serviço consultava a versão atual em `web.whatsapp.com/sw.js`, mas atualizava
apenas `store.DeviceProps.Version`. O payload de login e o hash de versão
continuavam usando o padrão do whatsmeow, `2.3000.1042386815`. O WhatsApp
recusava o handshake com `Client outdated (405)`, mesmo quando o log da
aplicação anunciava `2.3000.1053677024`.

O patch chama `store.SetWAVersion` com a versão já selecionada pelo serviço,
antes de criar o cliente. A API atualiza tanto o payload quanto o hash usado
no pareamento. Se a consulta falhar e não houver versão configurada, mantém
o padrão da biblioteca. A consulta existente continua com cache de uma hora.

A dependência whatsmeow permanece fixada: esta correção resolve a aplicação
da versão negociada, sem incorporar mudanças de API ou schema de uma atualização
ampla. Os patches de redação de URLs e descriptografia de votos permanecem.

## Build e atualização

```bash
bash scripts/build-evolution-go-redacted.sh
docker tag klead-evolution-go:0.7.2-pr145-redacted-poll1 klead-evolution-go:pre-compat-20261109
docker service update --no-resolve-image \
  --image klead-evolution-go:wa-compat-20261109 evolution_go_evolution_go
```

O script gera a imagem `klead-evolution-go:wa-compat-20261109`, com versão interna
`0.7.2-pr145-redacted-poll1-wa-compat1`. É a receita da imagem customizada de
produção; `build-evolution-go.sh` continua sendo a receita separada de novas
instalações. Não aplicar um stack diferente para atualizar esta instalação.

Antes da troca, preservar a imagem anterior e fazer backup dos bancos
`evolution_go_users` e `evolution_go_auth`. Não apagar instâncias ou sessões
para aplicar este patch. Atualizar somente o serviço Evolution GO.

Rollback da imagem, sem restaurar bancos:

```bash
docker service update --no-resolve-image \
  --image klead-evolution-go:pre-compat-20261109 evolution_go_evolution_go
```

## Validação em produção

- Build Docker concluído e serviço convergido na nova imagem.
- Patch local validado com `git apply --reverse --check` no código compilado.
- Instância Ramonzito: `/instance/connect` retornou HTTP 200, preservando webhook,
  assinaturas e configurações de mensageria existentes.
- `/instance/qr` retornou HTTP 200 e uma imagem PNG válida.
- `/instance/status`: `Connected=true`, `LoggedIn=false` durante o teste.
  Isso comprova conexão ao WhatsApp e disponibilidade de pareamento; autenticação
  final e envio/recebimento dependem da leitura do QR pelo celular.
- Após a leitura do QR, os logs registraram `QR Pair Success` e `Connected to
  Whatsapp`. A consulta final retornou `Connected=true`, `LoggedIn=true` e
  `connected=true` no banco. O novo container não registrou `Client outdated`.

As chamadas autenticadas de teste mantiveram os tokens dentro do backend.
QR codes, segredos e dumps não pertencem ao repositório.

## Mensagens recebidas não aparecem no KLEAD

Na mesma sessão, após o pareamento, Rica informou que suas respostas não chegavam
ao KLEAD. O Evolution GO recebia mensagens, mas a instância Ramonzito estava com
`webhook` vazio; não havia tentativas de entrega. Conexão autenticada ao WhatsApp
e entrega ao aplicativo são verificações distintas.

Foi configurado somente o webhook dessa instância, apontando para
`http://klead_backend:8000/webhook/RamonSDR?token=<segredo-da-instancia-KLEAD>`.
O teste autenticado com evento sem mensagem retornou HTTP 200. O registro usou
`POST /instance/connect` com o token da instância Evolution GO, preservando os
eventos `MESSAGE` e as opções RabbitMQ/WebSocket/NATS. A chamada atualiza a
configuração em banco e no runtime de uma instância já conectada, sem reiniciar
o serviço. O estado autenticado permaneceu válido.

Preservar o webhook ao conectar pelo manager: um `webhookUrl` vazio nessa chamada
substitui a URL anterior. O identificador na URL é o do KLEAD (`RamonSDR`), que
difere do nome no Evolution GO (`Ramonzito`). O token Evolution GO e o segredo
do webhook KLEAD têm funções distintas. Não alterar provedor, IA ou credenciais
para reparar apenas o encaminhamento de mensagens.

Mensagens anteriores à configuração não têm reentrega garantida; validar com
uma nova mensagem real e conferir o recebimento no backend.

Validação após o reparo: duas entregas reais registradas pelo Evolution GO,
ambas recebidas com HTTP 200 pelo backend e nenhuma falha de webhook no período
observado. Consulta posterior ao PostgreSQL confirmou três mensagens com
`role=user` nos últimos 15 minutos na conversa ativa de RamonSDR; a mais recente
às 21:48 de 2026-11-08 (America/Sao_Paulo). Não foi necessário enviar mensagem
externa sintética ou alterar a configuração de IA para comprovar o recebimento.

## Atualização para 0.7.3 — 2026-12-07

Receita de produção e de novas instalações unificadas em
`scripts/build-evolution-go-redacted.sh`, revisão oficial fixada em
`80d7c72c0727e091425d10f5654b7ccf07e01abe`.
Imagem: `klead-evolution-go:0.7.3-klead1`; versão interna:
`0.7.3-klead-patches1`. Preservados os patches de redação de URLs,
JID dos votos e aplicação da versão de handshake negociada.
O upstream corrige o pool de autenticação PostgreSQL e atualiza whatsmeow.
A resposta de blocklist muda de `JIDs` para `Items`; conferir consumidores.

Antes da implantação, executar backup dos três bancos e preservar a imagem
anterior. Atualizar somente a imagem do serviço existente com
`docker service update --no-resolve-image --image klead-evolution-go:0.7.3-klead1 evolution_go_evolution_go`.
Não reaplicar o stack em instalações personalizadas. Conferir autenticação,
webhook e saúde do KLEAD após a convergência. Rollback: imagem anterior
`klead-evolution-go:wa-compat-20261109`.
