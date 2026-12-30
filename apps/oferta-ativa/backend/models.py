import os

import aiosqlite

from migrations import run_migrations

# Em Docker o volume é /app/contacts; localmente (testes/dev) usa contacts/ do repo
# ou DB_PATH explícito via env.
def read_env_or_file(name: str, default: str = "") -> str:
    """Lê segredo via `<NAME>_FILE` (Docker Swarm secrets) com fallback para `<NAME>`."""
    file_path = os.getenv(f"{name}_FILE", "").strip()
    if file_path and os.path.isfile(file_path):
        try:
            with open(file_path, "r", encoding="utf-8") as handle:
                return handle.read().strip()
        except OSError:
            pass
    return os.getenv(name, default).strip()


_DEFAULT_DB = os.getenv("DB_PATH")
if _DEFAULT_DB:
    DB_PATH = _DEFAULT_DB
elif os.path.isdir("/app/contacts"):
    DB_PATH = "/app/contacts/autodialer.db"
else:
    _here = os.path.dirname(os.path.abspath(__file__))
    DB_PATH = os.path.join(os.path.dirname(_here), "contacts", "autodialer.db")


async def connect_db(**kwargs) -> aiosqlite.Connection:
    """Abre conexão SQLite com WAL e timeout de lock — padrão do app."""
    db = await aiosqlite.connect(DB_PATH, **kwargs)
    await db.execute("PRAGMA journal_mode=WAL")
    await db.execute("PRAGMA busy_timeout=5000")
    await db.execute("PRAGMA foreign_keys=ON")
    return db


async def init_db():
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("PRAGMA busy_timeout=5000")
        await db.execute("PRAGMA foreign_keys=ON")
        await db.execute("""
            CREATE TABLE IF NOT EXISTS campaigns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                status TEXT DEFAULT 'paused',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                started_at TIMESTAMP,
                active_elapsed_seconds INTEGER DEFAULT 0,
                active_since TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER,
                name TEXT,
                phone TEXT,
                status TEXT DEFAULT 'pending',
                called_at TIMESTAMP,
                result TEXT,
                tentativas INTEGER DEFAULT 0,
                proxima_tentativa TIMESTAMP,
                FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS whatsapp_contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT,
                phone TEXT NOT NULL,
                template_used TEXT,
                note TEXT,
                sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                status TEXT DEFAULT 'sent'
                , owner_agent_id INTEGER
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS whatsapp_templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        # Templates padrão
        await db.execute("""
            INSERT OR IGNORE INTO whatsapp_templates (id, title, message) VALUES
            (1, 'Envio de material', 'Olá {nome}! Conforme conversamos, segue o material que mencionei. Qualquer dúvida estou à disposição! 😊'),
            (2, 'Agradecimento', 'Olá {nome}! Foi um prazer falar com você. Fico à disposição para qualquer dúvida!'),
            (3, 'Proposta', 'Olá {nome}! Segue a proposta que preparei para você. Podemos conversar melhor sobre os detalhes?')
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS agentes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nome TEXT NOT NULL,
                extensao TEXT UNIQUE NOT NULL,
                senha_sip TEXT NOT NULL,
                status TEXT DEFAULT 'offline',
                ativo INTEGER DEFAULT 1,
                ultimo_heartbeat TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                usuario TEXT UNIQUE,
                senha_hash TEXT,
                senha_salt TEXT,
                aprovado INTEGER DEFAULT 1,
                numero TEXT,
                creci TEXT,
                role TEXT DEFAULT 'atendente',
                activation_token_hash TEXT,
                activation_token_created_at TIMESTAMP,
                criado_por TEXT
            )
        """)
        # Superadmin mora aqui, separado de `agentes` — de propósito, pra
        # nenhum endpoint de CRUD de corretor/gerente conseguir alcançá-lo
        # por engano. Não existe UPDATE/DELETE exposto pra essa tabela em
        # lugar nenhum da API: só é editável direto no banco (acesso ao
        # servidor), nunca pela aplicação.
        await db.execute("""
            CREATE TABLE IF NOT EXISTS admins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nome TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                senha_hash TEXT NOT NULL,
                senha_salt TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        # Uma linha por tentativa de chamada — é a base das métricas
        # (discadas/atendidas/não atendidas/sem agente) e do cronjob de
        # limpeza (ver backend/cleanup.py).
        await db.execute("""
            CREATE TABLE IF NOT EXISTS chamadas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                contato_id INTEGER,
                campanha_id INTEGER,
                corretor_id INTEGER,
                status_amd TEXT,
                resultado TEXT,
                iniciada_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                atendida_em TIMESTAMP,
                finalizada_em TIMESTAMP,
                duracao_segundos INTEGER,
                causa_erro TEXT,
                disposicao_manual TEXT,
                disposicao_em TIMESTAMP,
                FOREIGN KEY (contato_id) REFERENCES contacts(id),
                FOREIGN KEY (campanha_id) REFERENCES campaigns(id),
                FOREIGN KEY (corretor_id) REFERENCES agentes(id)
            )
        """)
        # Sessões de login — em banco (não em memória do processo nem em
        # armazenamento de credenciais do navegador), pra sobreviver a
        # restart/redeploy do backend e a navegação entre páginas
        # (index.html -> atendimento.html) sem depender de storage do
        # browser. O navegador só guarda um cookie httpOnly com o token.
        await db.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                tipo TEXT NOT NULL,
                agent_id INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        # Auditoria isolada do job diário que remove bridges Stasis vazios.
        # Não possui relacionamento nem escrita nas tabelas operacionais.
        await db.execute("""
            CREATE TABLE IF NOT EXISTS bridge_cleanup_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                iniciada_em TEXT NOT NULL,
                finalizada_em TEXT,
                status TEXT NOT NULL,
                bridges_encontrados INTEGER DEFAULT 0,
                bridges_vazios INTEGER DEFAULT 0,
                bridges_elegiveis INTEGER DEFAULT 0,
                bridges_removidos INTEGER DEFAULT 0,
                motivo TEXT DEFAULT ''
            )
        """)
        # Escala opcional por campanha. Sem linha aqui, a campanha usa a
        # escala global (AGENTES_ATIVOS) — o comportamento padrão do app.
        await db.execute("""
            CREATE TABLE IF NOT EXISTS campaign_agents (
                campaign_id INTEGER NOT NULL,
                agent_id    INTEGER NOT NULL,
                created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (campaign_id, agent_id),
                FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
                FOREIGN KEY (agent_id) REFERENCES agentes(id)
            )
        """)
        # Estados temporários de uso único para fluxo OIDC (PKCE + state + nonce).
        await db.execute("""
            CREATE TABLE IF NOT EXISTS oidc_auth_states (
                state TEXT PRIMARY KEY,
                nonce TEXT NOT NULL,
                code_verifier TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at REAL NOT NULL
            )
        """)
        # Vínculo explícito (iss, sub) -> admin/gerente. Fail-closed: nunca
        # faz auto-link por e-mail; somente identidades cadastradas entram.
        await db.execute("""
            CREATE TABLE IF NOT EXISTS oidc_identities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                iss TEXT NOT NULL,
                sub TEXT NOT NULL,
                role TEXT NOT NULL,
                admin_id INTEGER,
                agent_id INTEGER,
                email TEXT DEFAULT '',
                active INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(iss, sub)
            )
        """)
        await db.commit()
        await run_migrations(db)


async def get_db():
    return aiosqlite.connect(DB_PATH)


async def get_all_settings() -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT key, value FROM settings") as cur:
            rows = await cur.fetchall()
            return {row[0]: row[1] for row in rows}


async def get_setting_int(key: str, default: int) -> int:
    try:
        settings = await get_all_settings()
        raw = settings.get(key)
        if raw is None or raw == "":
            return default
        return int(raw)
    except (TypeError, ValueError):
        return default


async def upsert_settings(data: dict):
    async with aiosqlite.connect(DB_PATH) as db:
        for key, value in data.items():
            await db.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                (key, str(value)),
            )
        await db.commit()
