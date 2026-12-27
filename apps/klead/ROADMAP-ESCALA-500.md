# Roadmap de Escala — 500 instâncias

Resultado da auditoria de capacidade de 2026-07-07 e estado da execução.
Contexto: a arquitetura original tinha teto prático de ~20–50 instâncias.
Os bloqueadores estruturais foram removidos em 2026-07-08 (commits abaixo);
os itens restantes são os habilitadores do próximo patamar.

---

## Entregue em produção (2026-07-08)

### Item 1 — Persistência incremental de conversas (`6be8ac5`)

**Problema:** cada mensagem recebida disparava `sync_snapshot` — DELETE de
TODAS as conversas/mensagens de TODAS as instâncias no Postgres + re-INSERT
linha a linha. Custo O(tudo) por mensagem; o deepcopy segurava o
`conversations_lock` e travava todos os webhooks durante a cópia.

**Solução:** `upsert_conversation(instance_id, conv_key, conv)` em
`services/conversation_pg_service.py` grava UMA conversa por evento (upsert da
linha + regrava só as mensagens dela, em lote, numa transação).
`_save_conversation(instance_id, phone)` em `main.py` é o caminho quente;
falhas entram em `_dirty_convs` com retry a cada 60s. Deleções são explícitas
no PG (`delete_conversation` / `delete_instance_conversations`). O
`sync_snapshot` completo continua existindo como reparo de deriva horário
(`CONV_FULL_SYNC_MINUTES`, default 60), preservando o guard anti-wipe.

### Item 3 — Configs de instância incrementais (`6be8ac5`)

**Problema:** qualquer mudança de config re-criptografava (Fernet/HKDF) e
regravava TODAS as instâncias (`sync_all`), inclusive a cada 60s no auto-save.

**Solução:** `_save_instance_config(instance_id)` (upsert pontual) nos 21
endpoints de config; retry via `_dirty_instances`; `sync_all` só no boot
(re-encrypt), em migrações multi-instância e no reparo horário. Deleção de
instância deleta a linha explicitamente.

### Item 4 — Fim do O(N²) no status WhatsApp (`6be8ac5`)

**Problema:** cada consulta de status de UMA instância baixava a lista
COMPLETA (`GET /instance/all`) do Evolution GO. A home consultava N instâncias
a cada 15s → N × lista de N por ciclo, por aba aberta.

**Solução:** `get_all_instances` cacheado por servidor
(`EVO_INSTANCE_ALL_TTL`, default 10s, stale-on-error) em
`services/evolution_service.py` + endpoint batch `GET /instances/wa-states`
(1 fetch cacheado por servidor para todas as instâncias do usuário; instâncias
Meta com cache próprio de 60s). A home faz 1 chamada em vez de N.

### Item 5 — SSE async + polling relaxado (`fa26d8a`)

**Problema crítico encontrado:** o stream SSE de `/events/{id}` era um
generator síncrono — cada inbox aberto segurava 1 thread do pool do Starlette
(40 no total) bloqueada em `q.get(timeout=25)`. Com ~40 operadores, a API
inteira congelaria.

**Solução:** generator async (espera cooperativa no event loop, custo ~zero
por conexão ociosa). Inbox usa SSE para atualizar lista E conversa aberta;
pollings viraram fallback lento. Cadências: home 3s→10s, CRM 5s→15s/10s→30s,
supervisão 5s→15s/3s→10s, página da instância 2s→5s, inbox lista 10s→30s e
detalhe 5s→15s. Proxy Next repassa headers anti-buffering de SSE.

### Itens 7+8 — Loops enxutos e cache de conhecimento (`3417fbd`)

- `_load_knowledge` cacheado por assinatura (nome, mtime, tamanho) dos
  arquivos — a extração de PDF/DOCX rodava a CADA resposta da IA; invalidação
  automática em upload/remoção.
- `_check_followups`/`_check_auto_release` copiam só as conversas candidatas
  dentro do lock (antes copiavam todas a cada ciclo de 60s).
- Dedupe de follow-up via set `_followups_in_flight` no lugar de
  `threading.enumerate()` por conversa (era O(threads × conversas)).

---

## Pendente (em ordem recomendada)

### Item 2 — Conversas lidas do Postgres com paginação (o maior restante)

Hoje TODAS as conversas com TODAS as mensagens vivem em RAM (`core/state.py`),
carregadas integralmente no boot (`load_snapshot`). Com 500 instâncias ativas:
vários GB de RAM, boot de minutos (serviço fora do ar enquanto carrega) e
serialização pesada nos endpoints de listagem.

**O que fazer:** inbox/CRM passam a ler do PG com paginação (o schema já tem
os índices `conversations_instance_activity_idx` e
`conversation_messages_conversation_time_idx`); a RAM guarda no máximo um
cache quente. É a mudança mais invasiva — muda o caminho de leitura — e é o
PRÉ-REQUISITO do item 9. Fazer em sessão dedicada, com plano próprio.
Atenção: enquanto não for feito, a RAM é a fonte quente e o PG é escrito
incrementalmente — não inverter a direção de leitura parcialmente.

### Item 6 — Scheduler único para timers

Cada conversa em debounce cria um `threading.Timer` (= 1 thread); campanhas,
follow-ups e auto-release também criam threads avulsas. Substituir por um
scheduler único (heap de deadlines + pool de workers). Médio esforço,
reduz o teto de threads do processo.

### Item 9 — Múltiplos workers / réplicas (depende do item 2)

Com o estado fora da RAM: subir uvicorn com múltiplos workers e/ou
`replicas > 1` no Swarm. Exige mover rate-limit (slowapi) e sessões para
armazenamento externo (ex.: Redis) e revisar os loops de background para
rodarem em um único worker (ex.: lock distribuído ou serviço separado).

### Item 10 — Dimensionamento de infra (não é código)

- 500 sessões whatsmeow no Evolution GO: medir RAM/CPU por sessão e
  dimensionar a VPS (hoje tudo roda num nó manager único).
- Postgres: conexões (pool do app = 40 por padrão, `PG_POOL_MAXCONN`) +
  conexões do Evolution GO; avaliar `max_connections` e memória.
- Disco: mídia temporária em `/media/temp` com 500 instâncias recebendo
  áudio/imagem — monitorar volume `klead_data`.

---

## Monitoramento pós-mudanças

```bash
# Fila de retry vazia = persistência incremental saudável
sudo docker service logs klead_backend --since 24h 2>&1 | grep -iE 'retry agendado|falha'

# Reparo horário rodando sem erro
sudo docker service logs klead_backend --since 24h 2>&1 | grep -i 'sync completo'

# Saúde geral
sudo docker exec $(sudo docker ps --filter name=klead_backend -q | head -n1) \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).read().decode())"
```

## Rollback

Imagens taggeadas antes de cada deploy: `klead_backend:pre-<commit>` e
`klead_frontend:pre-<commit>`.

```bash
sudo docker tag klead_backend:pre-<commit> klead_backend:latest
sudo docker service update --force klead_backend
```

## Knobs novos (env)

| Variável | Default | Efeito |
|---|---|---|
| `CONV_FULL_SYNC_MINUTES` | 60 | Intervalo do sync completo de conversas/configs (reparo de deriva) |
| `EVO_INSTANCE_ALL_TTL` | 10 | TTL (s) do cache de `GET /instance/all` por servidor Evolution GO |
| `SSE_MAX_PER_INSTANCE` | 20 | Teto de streams SSE simultâneos por instância (já existia) |
| `INBOUND_MAX_WORKERS` | 64 | Threads do pool de processamento inbound (já existia) |
| `PG_POOL_MAXCONN` | 40 | Conexões máximas do pool Postgres (já existia) |
