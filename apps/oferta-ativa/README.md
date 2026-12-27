# Oferta Ativa

Discador automático para campanhas de atendimento. O sistema importa listas de
contatos, origina chamadas por um tronco SIP e encaminha chamadas atendidas para
posições WebRTC disponíveis no navegador.

## Estado atual

- Produção em Docker Swarm, publicada por Traefik com HTTPS/WSS.
- Backend FastAPI e banco SQLite persistente.
- Asterisk com PJSIP, AMD, ARI/Stasis e WebRTC.
- Painel administrativo separado da tela do atendente.
- Posições de atendimento criadas dinamicamente pelo backend.
- Campanhas, métricas, reciclagem, descarte e exportação de contatos.
- Card sanitizado de atividade para o atendente, sem indicar quem receberá a
  ligação.
- Limpeza diária e auditada de bridges Stasis vazios.
- Firewall externo permite somente web, SSH, SIP e a faixa RTP necessária.
- Fluxo real validado com chamada atendida, bridge, áudio bidirecional,
  finalização e retorno imediato do atendente para disponível.

## Stack

| Camada | Tecnologia |
|---|---|
| Telefonia | Asterisk, PJSIP, AMD e ARI/Stasis |
| API | Python 3.11, FastAPI e aiohttp |
| Persistência | SQLite (`contacts/autodialer.db`) |
| Interface | HTML, CSS, JavaScript e SIP.js |
| Áudio no navegador | WebRTC com DTLS-SRTP |
| Produção | Docker Swarm e Traefik |

## Telas e perfis

- `/` — entrada pública e painel de superadmin/gerente após autenticação.
- `/atendimento` — posição de atendimento ativada por chave, com softphone.
- Superadmin — campanhas, usuários, tronco SIP, parâmetros e relatórios.
- Gerente — campanhas e gestão operacional permitida.
- Atendente — recebe chamadas, acompanha atividade sanitizada e usa os recursos
  disponibilizados na tela de atendimento.

As credenciais do tronco SIP nunca são entregues ao navegador. A API também não
retorna a senha SIP armazenada; um campo de senha vazio preserva o segredo atual.

## Estrutura

```text
ofertaativa/
├── asterisk/              configurações do Asterisk
├── backend/               API, autenticação, discador e roteador ARI
│   ├── activity_view.py   visão somente leitura para o atendente
│   └── bridge_cleanup.py  limpeza diária e auditada de bridges vazios
├── frontend/              painel administrativo e tela do atendente
├── contacts/              banco e arquivos de importação
├── docker-compose.yml     ambiente local
├── docker-stack.yml       produção em Docker Swarm
├── DEPLOY.md              implantação e atualização
└── GUIA-ADMIN.md          operação do painel
```

Arquivos reais de ambiente, bancos, certificados PEM, configurações PJSIP
geradas e backups locais são ignorados pelo Git.

## Ambiente local

1. Copie `.env.example` para `.env`.
2. Preencha credenciais de teste e gere certificados DTLS.
3. Suba os serviços:

```bash
docker compose up --build -d
docker compose ps
```

O painel local fica em `http://localhost:8000`. O `docker-compose.yml` publica o
ARI/WebSocket do Asterisk para desenvolvimento; essa exposição não deve ser
replicada diretamente em produção.

## Fluxo da chamada

```mermaid
flowchart LR
    A[Campanha] --> D[Discador]
    D --> ARI[ARI do Asterisk]
    ARI --> T[Tronco SIP]
    T --> L[Lead]
    L --> DP[Answer e dialplan]
    DP --> S1[Stasis: lead]
    S1 --> R[Roteador do backend]
    R --> I[INVITE WebRTC para atendente livre]
    I --> P[Atendente aceita]
    P --> S2[Stasis: atendente]
    S2 --> B[Bridge de áudio]
    L --> B
    B --> DB[(SQLite e status livre)]
```

1. O gerente inicia uma campanha.
2. O discador origina a perna do lead pelo ARI.
3. Ao atender, o lead passa por `Answer()` e entra em
   `Stasis(ofertaativa-router, ...)`.
4. O roteador escolhe uma posição livre com contato SIP registrado.
5. O Asterisk envia o `INVITE` ao SIP.js por WSS.
6. Quando o atendente aceita, sua perna também entra em Stasis; o roteador cria
   o bridge entre lead e atendente.
7. O encerramento é persistido e o atendente retorna para `livre`.

O WebSocket `/ws` pertence ao SIP/WebRTC do navegador. Os WebSockets do backend,
incluindo `/events-ws` e `/atendimento-atividade-ws`, não substituem o SIP e não
originam chamadas.

## Cadência de discagem

Os parâmetros abaixo definem a política operacional do discador. Eles não são
limites publicados pela MeuDID: a documentação comercial disponível informa que
as chamadas ilimitadas pressupõem tráfego corporativo padrão e que o uso em
formato Trunk SIP pode ter restrições. Confirme com o suporte da operadora a
quantidade de canais contratada e eventuais regras específicas do plano antes de
aumentar volume ou simultaneidade.

| Parâmetro no painel | Valor inicial | Função no app |
|---|---:|---|
| Intervalo mín. (s) | 15 | Menor pausa aleatória antes do próximo lote de chamadas após a liberação de capacidade. Evita rajadas de discagem. |
| Intervalo máx. (s) | 25 | Maior pausa aleatória. Com mínimo de 15 s, cada novo lote espera um valor aleatório entre 15 e 25 s. |
| Timeout lead (s) | 25 | Tempo máximo de espera pela evolução da chamada do lead. Ao expirar sem atendimento/resultado, a tentativa é tratada como não atendida conforme a política de reciclagem. |
| Toque do corretor (s) | 15 | Tempo máximo para o atendente WebRTC aceitar o INVITE depois que um lead humano chega ao roteador. Se não aceitar, a chamada é liberada conforme o resultado do roteador. |

O agendador libera um novo lote somente quando a capacidade configurada de
atendentes ativos não está ocupada por chamadas em andamento e depois do
intervalo aleatório. A campanha também exige ao menos uma posição SIP online ao
ser iniciada. Para operação com um atendente, mantenha **1 atendente ativo**; o
número de canais do Trunk SIP pode continuar em 2, mas não deve ser usado para
originar duas chamadas quando existe apenas uma posição de atendimento.

Os valores de 15–25 s / 25 s / 15 s são um perfil mais rápido que a configuração
histórica de 45–120 s / 30 s / 20 s. Monitore taxa de atendimento,
abandono, tentativas e reclamações antes de reduzir mais a cadência.

## Atividade visível ao atendente

O card “Chamadas sendo realizadas” é separado do fluxo operacional:

- consulta apenas o estado já persistido no SQLite;
- mostra no máximo dois números mascarados;
- exibe totais de realizadas e atendidas;
- mantém informação recente após o fim da campanha;
- não informa qual atendente receberá cada chamada;
- não envia comandos ao discador, roteador ou Asterisk.

## Limpeza diária de bridges

`backend/bridge_cleanup.py` agenda uma execução diária às 03:00 no fuso
`America/Sao_Paulo`. O job só considera bridges Stasis `simple_bridge`, vazios e
mais antigos que 60 minutos. Antes de cada remoção, ele confirma ausência de
campanha, contatos em chamada, chamadas abertas, atendentes em chamada e canais
ARI ativos. O resultado aparece no painel do superadmin.

## Diagnóstico de telefonia

Na VPS:

```bash
docker service ls --filter name=ofertaativa
ASTERISK_CID=$(docker ps -q --filter name=ofertaativa_asterisk | head -1)
docker exec "$ASTERISK_CID" asterisk -rx "pjsip show registrations"
docker exec "$ASTERISK_CID" asterisk -rx "pjsip show contacts"
docker exec "$ASTERISK_CID" asterisk -rx "core show channels verbose"
docker exec "$ASTERISK_CID" asterisk -rx "bridge show all"
docker exec "$ASTERISK_CID" asterisk -rx "ari show app ofertaativa-router"
docker service logs ofertaativa_backend --since 10m --timestamps
```

Fluxo saudável nos logs:

```text
StasisStart do lead
originando INVITE
StasisStart do agente: canal atendido
chamada conectada
```

Antes de reiniciar qualquer serviço, confirme que não existem campanhas ou
chamadas ativas e preserve os logs. Reiniciar o Asterisk interrompe tronco,
softphones e chamadas; não é procedimento rotineiro de deploy do backend.

## Testes

```bash
cd backend
python -m pytest tests/test_smoke.py -q -p no:cacheprovider
```

Os testes automatizados não substituem uma chamada real. Após alterações de
telefonia, valide registro do trunk, toque, atendimento, áudio nos dois sentidos,
encerramento e retorno imediato para disponível.

## Documentação

- [Deploy e atualização](./DEPLOY.md)
- [Guia do painel administrativo](./GUIA-ADMIN.md)
- [Estado e próximos passos](./PLANO.md)
- [Licença](./LICENSE.md)
