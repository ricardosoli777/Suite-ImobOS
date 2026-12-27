# CLAUDE.md — Guia rapido KLEAD

Guia curto para agentes trabalharem neste repo sem quebrar producao.
Para detalhes operacionais adicionais, veja [OPERACAO-DEPLOY-GIT.md](./OPERACAO-DEPLOY-GIT.md).

---

## Regras obrigatorias

1. Antes de editar arquivo, rodar comando destrutivo, acessar VPS ou fazer deploy: mostre o plano e aguarde autorizacao.
2. Nao mude a abordagem no meio do caminho sem explicar e pedir aprovacao.
3. Deploy de frontend sempre exige `docker build`; `docker service update --force` sozinho nao recompila Next.js.
4. Nunca sobrescreva mudancas locais do usuario. Confira `git status` antes de commit/pull/deploy.
5. Em PowerShell, use `-LiteralPath` para caminhos com `[id]`; nao use `&&`.

---

## Producao

| Campo | Valor |
|---|---|
| VPS | definida pelo usuário no instalador |
| Usuario | usuário SSH informado pelo usuário, com root/sudo |
| SSH | `ssh -i /caminho/para/chave USUARIO@HOST_DA_VPS` |
| Projeto | `/root/klead` |
| Frontend | `/root/klead/dashboard/frontend` |
| Backend | `/root/klead/dashboard/backend` |
| Deploy | Docker Swarm |

Servicos Swarm principais:

- `klead_frontend`
- `klead_backend`
- `evolution_go_evolution_go`
- `postgres_postgres`
- `traefik_traefik`

Checagem somente leitura:

```bash
sudo docker service ls
sudo docker service ps klead_frontend
sudo docker service ps klead_backend
sudo docker service logs klead_backend --tail 80 --since 30m
sudo docker service logs klead_frontend --tail 80 --since 30m
sudo docker exec $(sudo docker ps --filter name=klead_backend -q | head -n1) python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).read().decode())"
```

---

## Deploy

Frontend:

```bash
cd /root/klead
git status --short --branch
git pull --ff-only
docker build -t klead_frontend:latest ./dashboard/frontend
docker service update --force klead_frontend
```

Backend:

```bash
cd /root/klead
git status --short --branch
git pull --ff-only
docker build -t klead_backend:latest ./dashboard/backend
docker service update --force klead_backend
```

Depois do deploy:

```bash
sudo docker service ps klead_frontend
sudo docker service ps klead_backend
sudo docker service logs klead_backend --tail 80 --since 10m
sudo docker service logs klead_frontend --tail 80 --since 10m
```

---

## Projeto

KLEAD qualifica leads via WhatsApp. O Evolution GO envia webhook para o backend, o backend registra a conversa, chama IA quando o SDR automatico esta ativo e envia resposta ou passa para humano.

Stack:

- Backend: FastAPI + Python 3.12 em `dashboard/backend`
- Frontend: Next.js 16 + React 19 em `dashboard/frontend`
- Persistencia principal: PostgreSQL + arquivos no volume Docker
- Mensageria: Evolution GO e Meta Cloud API
- UI chama backend via proxy server-side em `dashboard/frontend/app/api/proxy/[...path]/route.ts`

Arquivos importantes:

- `dashboard/backend/main.py` — app FastAPI, estado e helpers principais
- `dashboard/backend/routers/` — endpoints por dominio
- `dashboard/backend/services/` — regras de negocio e integracoes
- `dashboard/frontend/lib/api.ts` — cliente HTTP do frontend
- `dashboard/frontend/proxy.ts` — protecao de rotas no Next
- `dashboard/frontend/app/instances/[id]/page.tsx` — dashboard da instancia
- `dashboard/frontend/app/instances/[id]/inbox/page.tsx` — inbox SDR
- `scripts/fix-webhook.py` — recupera webhook do Evolution GO

---

## Variaveis essenciais

Configuração privada em `/etc/klead/klead.env`; não versionar credenciais. O template `.env.example` fica vazio de segredos.

```env
DASHBOARD_SECRET=<secret>
WEBHOOK_SECRET=<secret>
CLOUDFLARE_TUNNEL_TOKEN=<token>
PUBLIC_WEBHOOK_BASE=<url_publica>
EVO_PG_HOST=<host>
EVO_PG_PASSWORD=<senha>
```

Frontend usa:

- `API_KEY=${DASHBOARD_SECRET}` somente no servidor Node
- `BACKEND_URL=http://backend:8000`

Nunca expor API key no browser. O frontend deve chamar `/api/proxy`.

---

## Seguranca e fluxo critico

- Endpoints internos exigem `X-API-Key`.
- Webhooks usam `?token={WEBHOOK_SECRET}` ou assinatura Meta.
- TODO o estado (conversas, instancias, users, tokens, assignments, ai_config, CRM) vive no PostgreSQL banco `klead` — unica fonte de verdade desde `fe5ca78`. Nao existem mais JSONs de estado nem flags de migracao.
- Startup e fail-fast: PG configurado mas indisponivel aborta o processo (nunca subir vazio — o sync faria delete+regrava e apagaria o banco). Sem PG configurado (dev/teste), sobe vazio com aviso.
- Credenciais sensiveis sao criptografadas com chave derivada de `DASHBOARD_SECRET` antes de persistir.
- Em JSON no volume ficam so artefatos operacionais: alerts, fila/historico de campanha, knowledge, midia temporaria.
- O campo `evo_instance_name` pode diferir do `instance_id`; webhook usa o `instance_id` do KLEAD.
- Mídia temporaria em `/media/temp/{filename}` e publica por design; nomes sao UUIDs.

Fluxo Evolution GO:

```text
Evolution GO -> POST /webhook/{instance_id}?token=...
backend valida token
ignora fromMe/grupo
salva conversa
se IA ativa: qualifica lead
envia resposta ou handoff humano
```

---

## Comandos locais

Antes de mexer:

```powershell
git status --short --branch
git fetch origin
git rev-list --left-right --count HEAD...origin/main
```

Frontend:

```powershell
cd dashboard/frontend
npm ci
npm run lint
npm run build
npm audit
```

Backend:

```powershell
cd dashboard/backend
python -m pytest tests
```

Quando `python` do sandbox nao tiver dependencias, usar o Python do ambiente do usuario ou rodar com permissao apropriada.

---

## Convencoes

- Python: `snake_case`.
- TypeScript: componentes `PascalCase`, funcoes `camelCase`.
- UI: Tailwind inline, tema escuro WhatsApp quando aplicavel.
- OpenAI moderno: `max_completion_tokens`.
- Anthropic/Groq: `max_tokens`.
- Evite refatoracao fora do escopo.

---

## Estado conhecido recente (2026-07-08)

- Escala para 500 instancias: itens 1/3/4/5/7/8 do roadmap ENTREGUES (`6be8ac5`, `fa26d8a`, `3417fbd`) — persistencia incremental de conversas/configs, status batch com cache, SSE async, cache de knowledge. Pendencias e detalhes em [ROADMAP-ESCALA-500.md](./ROADMAP-ESCALA-500.md). Conversas ainda vivem em RAM (fonte quente de leitura) ate o item 2 do roadmap.
- Migracao JSON→Postgres CONCLUIDA e codigo legado removido (`fe5ca78`); JSONs finais arquivados em `/var/backups/klead-postgres/klead-json-final-archive-*.tar.gz`.
- Backup diario do Postgres testado com restore real (procedimento: restaurar dump `-Fc` com `pg_restore -C` num container `postgres:14` temporario).
- Flags de env em producao: mudanca exige editar `/etc/klead/klead.env` e reaplicar com `bash scripts/update.sh all --config` (o `--force` sozinho nao rele o .env).
- Imagens de rollback ficam taggeadas como `klead_backend:pre-<commit>`.
