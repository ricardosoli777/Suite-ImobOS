# AGENTS.md — Guia técnico KLEAD

Contexto de arquitetura para agentes de IA. **Acesso, credenciais e procedimentos
de deploy estão no [CLAUDE.md](./CLAUDE.md)** — este arquivo não os duplica.
Última revisão completa: 2026-07-07.

---

## Regras de comportamento (leia primeiro)

1. **Mostrar o plano e aguardar autorização** antes de editar arquivo, rodar comando destrutivo, acessar a VPS ou fazer deploy.
2. **Não mudar de abordagem no meio** sem explicar e pedir aprovação.
3. **Deploy de frontend exige `docker build`** — `docker service update --force` sozinho não recompila o Next.js.
4. **Nunca sobrescrever mudanças locais do usuário** — conferir `git status` antes de commit/pull/deploy.

---

## O que é o KLEAD

SaaS de qualificação de leads via WhatsApp. Leads chegam por Evolution GO
(WhatsApp não-oficial) ou Meta Cloud API (WhatsApp oficial + Lead Ads). Um SDR
de IA conversa com o lead, dá score, e responde ou passa para humano. Inclui
CRM kanban, inbox de supervisão, disparador de campanhas e métricas de Meta Ads.

## Stack

| Camada | Tecnologia |
|---|---|
| Backend | FastAPI + Python 3.12 (`dashboard/backend`) |
| Frontend | Next.js 16 + React 19 (`dashboard/frontend`) |
| Banco | PostgreSQL 14 (Docker Swarm, serviço `postgres_postgres`) |
| Mensageria | Evolution GO (whatsmeow) e Meta Cloud API |
| IA | OpenAI / Anthropic / Groq (configurável por instância, fallback global) |
| Deploy | Docker Swarm + Traefik na VPS (ver CLAUDE.md) |
| Erros | Sentry (backend, `SENTRY_DSN`, `send_default_pii=False`) |

---

## Persistência — Postgres é a única fonte de verdade

Desde `fe5ca78` (2026-07-07) **todo o estado vive no PostgreSQL**:

| Banco | Conteúdo |
|---|---|
| `klead` | conversas, mensagens, CRM, instâncias, `klead_settings` (users, revoked_tokens, assignments, ai_config, patterns), webhook_events, auditoria |
| `evolution_go_users` | dados do Evolution GO (`instances`, `messages`, `labels`, `runtime_configs`) |
| `evolution_go_auth` | sessões de criptografia do WhatsApp (whatsmeow) |

Regras que o código garante:

- **Fail-fast no startup**: PG configurado mas indisponível → o processo aborta
  (`RuntimeError`). Nunca sobe com estado vazio, porque `sync_snapshot` faz
  delete+regrava e apagaria os dados reais. Sem PG configurado (dev/teste),
  sobe vazio com warning — é assim que os testes rodam.
- **Fallback de `dbname` é sempre `"klead"`** (nunca `EVO_PG_DB`) — commit `4f34e08`;
  cair no banco do Evolution GO já causou tabelas órfãs em produção.
- Em JSON no volume ficam só artefatos operacionais: `alerts.json`, fila/histórico
  de campanha (`progress/`), base de conhecimento, mídia temporária, e o snapshot
  horário do CRM em `backups/` (camada extra, independente do pg_dump).
- Credenciais sensíveis são criptografadas (Fernet, chave derivada de
  `DASHBOARD_SECRET`) antes de persistir.

Backup: dump diário `pg_dump -Fc` dos 3 bancos via `klead-pg-backup.timer`
(script versionado em `scripts/pg-backup.sh`, instalado em
`/usr/local/bin/klead-pg-backup.sh` — manter os dois em sincronia). Retenção 14
dias local + cópia off-site via rclone (remote `klead-offsite`) quando configurado.
Restore testado: `pg_restore -C` num container `postgres:14` descartável.

---

## Fluxo principal — webhook Evolution GO

```text
Evolution GO → POST /webhook/{instance_id}?token={webhook_secret da instância}
  backend valida token (401 se errado, 503 se instância sem secret)
  ignora IsFromMe / IsGroup
  _submit_inbound → ThreadPoolExecutor (64 workers)
    _handle_inbound: salva mensagem na conversa (unread=True)
      ai_paused? → só salva (humano no controle)
      inbound_ai_enabled? → _schedule_ai_response (debounce ≥2s por conversa)
        qualify_lead (IA) → reply | handoff | disqualify + score
        keywords de auto_handoff também forçam stage=handoff
        resposta via send_outbound_text (Evolution ou Meta)
```

O mesmo endpoint atende a **Meta Cloud API** (identificada por
`object=whatsapp_business_account`, validada por `X-Hub-Signature-256`).
Todo o processamento roda via `run_in_threadpool` — nunca bloquear o event
loop com psycopg2/requests síncronos dentro de handler `async`.

Detalhe recorrente: `evo_instance_name` (nome no Evolution GO) pode diferir do
`instance_id` do KLEAD — o webhook usa sempre o `instance_id`.
`scripts/fix-webhook.py` recupera a URL de webhook no banco do Evolution GO.

---

## Arquitetura do backend

- `main.py` — app FastAPI, estado em memória (`core/state.py`: dicts + locks,
  carregados do PG no boot), helpers compartilhados expostos via `app.state.*`
  para os routers (evita import circular).
- `routers/` — endpoints por domínio (webhook, instances, conversations, crm,
  auth, admin, billing, media, meta_oauth, assignments).
- `services/` — regras de negócio e integrações; os `*_pg_service.py` encapsulam
  o acesso ao Postgres (pool em `pg_pool.py`).
- Estado em memória implica **1 réplica** do backend — decisão consciente para
  VPS única; o estado sobrevive a restart porque tudo é recarregado do PG.
- Endpoints internos exigem `X-API-Key` (= `DASHBOARD_SECRET`); rate limiting
  via slowapi; access log redige `token=`/`code=`/`state=` (filtro em `main.py`
  — redigir dentro de `record.args`, nunca zerar args).

## Arquitetura do frontend

- UI nunca fala com o backend direto: chama `/api/proxy/[...path]`
  (`app/api/proxy/[...path]/route.ts`), que injeta `API_KEY` só no servidor Node.
- `lib/api.ts` — cliente HTTP tipado; `proxy.ts` — proteção de rotas.
- Auth por cookie HttpOnly (`klead_token`, JWT); login não retorna token no body.
- Páginas principais: home (instâncias), `instances/[id]` (dashboard),
  `instances/[id]/inbox` (inbox SDR), `crm`, `supervisao`, `assignments`,
  `admin`, `settings`.
- Mídia recebida de WhatsApp usa `<img>` de propósito (URL dinâmica/temporária
  via proxy) — não converter para `next/image`.

---

## Testes

```powershell
cd dashboard/backend
python -m pytest tests   # roda sem Postgres (modo dev: warnings, estado vazio)
```

- `test_webhook_inbound_flow.py` — integração do fluxo crítico (token, filtros,
  conversa, decisões da IA) com provedores mockados.
- `test_pg_services.py` — contratos PG-only e fail-fast do startup.
- `test_security_fixes.py` — regressões de segurança (inclui o filtro de redação).

Frontend: `npm run lint` e `npm run build` devem passar limpos.

---

## Operação (resumo — detalhes no CLAUDE.md)

- Deploy backend/frontend: `git pull --ff-only` + `docker build` + `docker service update --force`.
- Antes de build, taggear rollback: `docker tag klead_backend:latest klead_backend:pre-<commit>`.
- Mudança de env: editar `/root/klead/.env` **e** `docker service update --env-add`
  (o `--force` sozinho não relê o `.env`). Sempre fazer backup do `.env` antes.
- `docker-stack.yml` interpola do `.env`; `docker stack deploy` só aplica env se
  o shell tiver as variáveis exportadas.
