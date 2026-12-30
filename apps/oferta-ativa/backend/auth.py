"""
Autenticação e papéis:

- Superadmin: fica na tabela `admins` (não em `agentes`), separado de
  propósito pra nenhum endpoint de CRUD de corretor/gerente conseguir
  alcançá-lo por engano. Semeado UMA VEZ no primeiro boot a partir de
  ADMIN_NOME/ADMIN_EMAIL/ADMIN_PASSWORD do .env (ver seed_admin_if_empty).
  Depois disso, o .env não é mais consultado — quem manda é a linha no
  banco. NENHUM endpoint da API dá UPDATE/DELETE em `admins`: só troca
  direto no banco (acesso ao servidor/dev), nunca pela aplicação.
- Gerente: corretor (`agentes.role = 'gerente'`) promovido pelo superadmin.
  Pode aprovar/gerenciar atendentes (fica "no lugar" do superadmin quando
  ele não está por perto), mas não pode promover ninguém a gerente nem
  mexer nas configurações do trunk SIP — isso continua exclusivo do
  superadmin (ver require_admin vs require_gerente_ou_admin).
- Atendente: corretor comum (`role = 'atendente'`, default no cadastro).

Sessões ficam na tabela `sessions` do banco (token -> tipo/agent_id) — não
em memória do processo nem em armazenamento de credenciais do navegador.
O navegador só guarda um cookie httpOnly (`session_token`); reiniciar o
backend NÃO derruba sessões ativas.

Hash de senha: bcrypt (preferencial). Hashes antigos em PBKDF2-HMAC-SHA256
continuam válidos e são re-hasheados para bcrypt no próximo login bem-sucedido.

NÃO existe autocadastro. Só superadmin e gerente criam corretor/gerente
(POST /agentes/criar-corretor), já com login pronto e aprovado. Corretor
comum não tem como se cadastrar sozinho nem promover a si mesmo.
"""

from __future__ import annotations

import hashlib
import os
import secrets
from datetime import datetime, timedelta

import aiosqlite
import bcrypt

from models import DB_PATH, read_env_or_file

# ─── Seed do superadmin (só usados na primeira subida) ──────────────────────
_SEED_ADMIN_NOME = os.getenv("ADMIN_NOME", "")
_SEED_ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "")
_SEED_ADMIN_PASSWORD = read_env_or_file("ADMIN_PASSWORD", "")

ADMIN_EMAIL = _SEED_ADMIN_EMAIL  # usado em displays; após o seed, a fonte de verdade é o banco

# Duração máxima da sessão (cookie + validação no servidor).
SESSION_MAX_DAYS = int(os.getenv("SESSION_MAX_DAYS", "30"))
# Idle timeout: se last_seen ficar parado por mais que isso, invalida.
SESSION_IDLE_HOURS = int(os.getenv("SESSION_IDLE_HOURS", "72"))
# Marca bcrypt no campo salt (hash bcrypt já embute o salt).
_BCRYPT_MARKER = "bcrypt"


async def seed_admin_if_empty():
    """Cria o superadmin no banco na primeira subida. Depois disso, esta
    função não faz mais nada (tabela não fica mais vazia) — trocar
    nome/e-mail/senha do superadmin exige UPDATE direto no banco."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT COUNT(*) FROM admins") as cur:
            (total,) = await cur.fetchone()
        if total > 0:
            return
        if (
            not _SEED_ADMIN_NOME
            or not _SEED_ADMIN_EMAIL
            or not _SEED_ADMIN_PASSWORD
            or _SEED_ADMIN_PASSWORD.startswith("CHANGE_ME")
        ):
            raise RuntimeError(
                "Defina ADMIN_NOME, ADMIN_EMAIL e ADMIN_PASSWORD fortes antes do primeiro boot"
            )
        senha_hash, salt = hash_password(_SEED_ADMIN_PASSWORD)
        await db.execute(
            "INSERT INTO admins (nome, email, senha_hash, senha_salt) VALUES (?, ?, ?, ?)",
            (_SEED_ADMIN_NOME, _SEED_ADMIN_EMAIL, senha_hash, salt),
        )
        await db.commit()


def hash_password(senha: str, salt: str | None = None) -> tuple[str, str]:
    """Gera hash bcrypt. O parâmetro salt legado é ignorado (bcrypt embute salt)."""
    digest = bcrypt.hashpw(senha.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")
    return digest, _BCRYPT_MARKER


def _is_bcrypt(digest: str, salt: str | None) -> bool:
    if salt == _BCRYPT_MARKER:
        return True
    return bool(digest and digest.startswith(("$2a$", "$2b$", "$2y$")))


def verify_password(senha: str, digest: str, salt: str | None) -> bool:
    if not digest:
        return False
    if _is_bcrypt(digest, salt):
        try:
            return bcrypt.checkpw(senha.encode("utf-8"), digest.encode("utf-8"))
        except (ValueError, TypeError):
            return False
    # Legado: PBKDF2-HMAC-SHA256 com salt em hex
    if not salt:
        return False
    check = hashlib.pbkdf2_hmac("sha256", senha.encode(), salt.encode(), 100_000).hex()
    return secrets.compare_digest(check, digest)


def password_needs_rehash(digest: str, salt: str | None) -> bool:
    return not _is_bcrypt(digest, salt)


async def _upgrade_password_hash(table: str, row_id: int, senha: str):
    """Re-hash transparente no login quando a senha ainda está em PBKDF2."""
    senha_hash, salt = hash_password(senha)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            f"UPDATE {table} SET senha_hash = ?, senha_salt = ? WHERE id = ?",
            (senha_hash, salt, row_id),
        )
        await db.commit()


async def create_session(tipo: str, agent_id: int | None = None) -> str:
    """Cria sessão nova e encerra as anteriores do mesmo ator (rotação)."""
    token = secrets.token_urlsafe(32)
    async with aiosqlite.connect(DB_PATH) as db:
        # Uma sessão ativa por ator: login novo derruba os tokens antigos.
        if agent_id is not None:
            await db.execute(
                "DELETE FROM sessions WHERE tipo = ? AND agent_id = ?",
                (tipo, agent_id),
            )
        else:
            await db.execute("DELETE FROM sessions WHERE tipo = ? AND agent_id IS NULL", (tipo,))
        await db.execute(
            "INSERT INTO sessions (token, tipo, agent_id, last_seen) VALUES (?, ?, ?, CURRENT_TIMESTAMP)",
            (token, tipo, agent_id),
        )
        await db.commit()
    return token


async def get_session(token: str | None) -> dict | None:
    if not token:
        return None
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT tipo, agent_id, created_at, last_seen FROM sessions WHERE token = ?",
            (token,),
        ) as cur:
            row = await cur.fetchone()
    if not row:
        return None
    session = dict(row)
    # A expiração precisa ser validada no servidor: expirar apenas o cookie
    # não invalida um token copiado por um atacante.
    try:
        created = datetime.fromisoformat(str(session["created_at"]))
        if created < datetime.now() - timedelta(days=SESSION_MAX_DAYS):
            await destroy_session(token)
            return None
        last_seen_raw = session.get("last_seen") or session["created_at"]
        last_seen = datetime.fromisoformat(str(last_seen_raw))
        if last_seen < datetime.now() - timedelta(hours=SESSION_IDLE_HOURS):
            await destroy_session(token)
            return None
    except (TypeError, ValueError):
        await destroy_session(token)
        return None

    # Sliding idle: atualiza last_seen (best-effort, sem travar request).
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute(
                "UPDATE sessions SET last_seen = CURRENT_TIMESTAMP WHERE token = ?",
                (token,),
            )
            await db.commit()
    except Exception:
        pass
    return session


async def destroy_session(token: str | None):
    if not token:
        return
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM sessions WHERE token = ?", (token,))
        await db.commit()


async def purge_expired_sessions() -> int:
    """Remove sessões expiradas por idade absoluta ou idle. Usado no cleanup."""
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            f"""DELETE FROM sessions WHERE
                created_at < datetime('now', '-{SESSION_MAX_DAYS} days')
                OR COALESCE(last_seen, created_at) < datetime('now', '-{SESSION_IDLE_HOURS} hours')"""
        )
        removed = cur.rowcount
        await db.commit()
    return removed


def _extract_token(authorization: str | None) -> str | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return authorization[len("Bearer ") :]


async def require_admin(authorization: str | None = None) -> bool:
    """Só o superadmin de verdade — nunca um gerente."""
    session = await get_session(_extract_token(authorization))
    return bool(session and session["tipo"] == "admin")


async def require_corretor(authorization: str | None = None) -> int | None:
    """Retorna o agent_id da sessão se for um corretor logado, senão None."""
    session = await get_session(_extract_token(authorization))
    if session and session["tipo"] == "corretor":
        return session["agent_id"]
    return None


async def require_atendente(authorization: str | None = None) -> int | None:
    """Retorna a posição de atendimento ativada nesta estação."""
    session = await get_session(_extract_token(authorization))
    if session and session["tipo"] == "atendente":
        return session["agent_id"]
    return None


async def require_agente(authorization: str | None = None) -> int | None:
    """Sessão de posição fixa ou conta legada de corretor."""
    return await require_atendente(authorization) or await require_corretor(authorization)


async def require_gerente_ou_admin(authorization: str | None = None) -> bool:
    """Superadmin sempre passa; corretor só passa se aprovado e role='gerente'."""
    if await require_admin(authorization):
        return True
    agent_id = await require_corretor(authorization)
    if not agent_id:
        return False
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT role, aprovado FROM agentes WHERE id = ?", (agent_id,)
        ) as cur:
            row = await cur.fetchone()
    return bool(row and row[1] and row[0] == "gerente")


async def get_admin(admin_id: int) -> dict | None:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT id, nome, email FROM admins WHERE id = ?", (admin_id,)
        ) as cur:
            row = await cur.fetchone()
    return dict(row) if row else None


async def login_admin(email: str, senha: str) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM admins WHERE email = ?", (email,)) as cur:
            row = await cur.fetchone()
    if not row or not verify_password(senha, row["senha_hash"], row["senha_salt"]):
        return {"error": "E-mail ou senha incorretos"}
    if password_needs_rehash(row["senha_hash"], row["senha_salt"]):
        await _upgrade_password_hash("admins", row["id"], senha)
    token = await create_session("admin", agent_id=row["id"])
    return {"token": token, "email": row["email"], "nome": row["nome"]}


async def criar_corretor(
    nome: str,
    usuario: str,
    senha: str,
    numero: str = "",
    creci: str = "",
    role: str = "atendente",
) -> dict:
    """Cria corretor/gerente com login já pronto e aprovado — só chamado por
    superadmin ou gerente (nunca pelo próprio interessado)."""
    from agents import _next_extensao, regenerate_pjsip_agents_conf, validar_nome

    if role not in ("atendente", "gerente"):
        role = "atendente"

    validar_nome(nome)
    senha_hash, salt = hash_password(senha)
    senha_sip = secrets.token_urlsafe(9)
    extensao = await _next_extensao()

    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            """INSERT INTO agentes (nome, extensao, senha_sip, usuario, senha_hash, senha_salt,
                                     numero, creci, aprovado, role)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)""",
            (nome, extensao, senha_sip, usuario, senha_hash, salt, numero, creci, role),
        )
        await db.commit()
        agent_id = cur.lastrowid

    await regenerate_pjsip_agents_conf()
    return {
        "id": agent_id,
        "nome": nome,
        "extensao": extensao,
        "role": role,
        "aprovado": True,
    }


async def redefinir_senha_corretor(agent_id: int, nova_senha: str):
    senha_hash, salt = hash_password(nova_senha)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE agentes SET senha_hash = ?, senha_salt = ? WHERE id = ?",
            (senha_hash, salt, agent_id),
        )
        # Logout forçado: senha nova invalida sessões antigas do corretor.
        await db.execute(
            "DELETE FROM sessions WHERE tipo = 'corretor' AND agent_id = ?",
            (agent_id,),
        )
        await db.commit()


async def login_corretor(usuario: str, senha: str) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM agentes WHERE usuario = ?", (usuario,)
        ) as cur:
            row = await cur.fetchone()

    if not row or not row["senha_hash"]:
        return {"error": "Usuário ou senha inválidos"}
    if not verify_password(senha, row["senha_hash"], row["senha_salt"]):
        return {"error": "Usuário ou senha inválidos"}
    if not row["aprovado"]:
        return {"error": "Cadastro ainda não aprovado pelo administrador"}
    if row["role"] == "atendente":
        return {"error": "Posições de atendimento são ativadas na Central com a chave da estação"}

    if password_needs_rehash(row["senha_hash"], row["senha_salt"]):
        await _upgrade_password_hash("agentes", row["id"], senha)

    token = await create_session("corretor", agent_id=row["id"])
    return {
        "token": token,
        "id": row["id"],
        "nome": row["nome"],
        "extensao": row["extensao"],
        "numero": row["numero"],
        "creci": row["creci"],
        "role": row["role"],
    }
