"""
Gerenciamento de agentes (corretores) — dinâmico via SQLite.
- single: chamada vai direto para o primeiro corretor livre
- multi:  chamada entra na fila ACD e vai para o primeiro corretor livre

Cada corretor vira um endpoint PJSIP gerado em asterisk/pjsip_agents.conf
(ver regenerate_pjsip_agents_conf). Toda alteração (criar/editar/remover)
regenera o arquivo e manda o Asterisk recarregar o módulo pjsip via ARI,
sem precisar editar pjsip.conf à mão nem reiniciar o container.
"""

import os
import re
import secrets
import hashlib
import asyncio

import aiohttp
import aiosqlite

from models import DB_PATH, read_env_or_file

# OA-SEC-01: nome/extensão viram texto literal no arquivo pjsip_agents.conf
# (ver AGENT_BLOCK/regenerate_pjsip_agents_conf). Sem essa validação, alguém
# com acesso de gerente poderia injetar quebras de linha ou diretivas
# Asterisk através desses campos.
EXTENSAO_RE = re.compile(r'^agent\d+$')
_NOME_CARACTERES_PROIBIDOS = ('\r', '\n', '#', ';', '[', ']')


class ValidationError(ValueError):
    pass


def validar_extensao(extensao: str) -> None:
    if not EXTENSAO_RE.match(extensao or ""):
        raise ValidationError("Extensão inválida — use o formato agentN")


def validar_nome(nome: str) -> None:
    if any(c in (nome or "") for c in _NOME_CARACTERES_PROIBIDOS):
        raise ValidationError("Nome contém caracteres não permitidos")

ASTERISK_HOST = os.getenv("ASTERISK_HOST", "asterisk")
ARI_USER      = os.getenv("ASTERISK_ARI_USER", "")
ARI_PASS      = read_env_or_file("ASTERISK_ARI_PASS", "")
ARI_BASE      = f"http://{ASTERISK_HOST}:8088/ari"
AMI_PORT       = int(os.getenv("ASTERISK_AMI_PORT", "5038"))

# Diretório onde o backend escreve pjsip_agents.conf — montado também
# no container do Asterisk (mesmo arquivo, dois bind mounts).
ASTERISK_CONF_DIR = os.getenv("ASTERISK_CONF_DIR", "/app/asterisk_conf")
PJSIP_AGENTS_PATH = os.path.join(ASTERISK_CONF_DIR, "pjsip_agents.conf")

DIAL_MODE = "multi"  # sempre múltiplo — sem modo "único" (ver get_mode)

VALID_STATUS = ("offline", "livre", "em_chamada", "pausado")
SEED_TOTAL_AGENTES = 20


# ─── Modo de discagem ────────────────────────────────────────────────────
# Não existe mais modo "único" — o app sempre disca em paralelo, respeitando
# o número de corretores ativos (que por sua vez deve refletir os canais
# simultâneos que o trunk SIP contratado permite, mínimo 2).

def get_mode() -> str:
    return DIAL_MODE


async def load_mode_from_db():
    pass  # não há mais nada a carregar — sempre "multi"


# ─── Seed inicial ──────────────────────────────────────────────────────────

async def seed_agents_if_empty():
    """Não cria posições fictícias: cada posição nasce no painel do gestor."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES ('AGENTES_ATIVOS', '0')"
        )
        await db.commit()


# ─── CRUD ──────────────────────────────────────────────────────────────────

def sanitize_agent(a: dict) -> dict:
    """Remove campos sensíveis antes de devolver pro frontend (nunca vaza
    senha_sip/senha_hash/senha_salt em listagens públicas)."""
    return {k: v for k, v in a.items() if k not in (
        "senha_sip", "senha_hash", "senha_salt", "activation_token_hash",
    )}


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _new_activation_token() -> str:
    return f"oa_{secrets.token_urlsafe(32)}"


async def get_agents() -> list:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM agentes ORDER BY id") as cur:
            rows = await cur.fetchall()
            return [dict(r) for r in rows]


async def get_agent(agent_id: int) -> dict | None:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM agentes WHERE id = ?", (agent_id,)) as cur:
            row = await cur.fetchone()
            return dict(row) if row else None


async def rotate_agent_sip_password(agent_id: int) -> dict | None:
    """Gira a credencial do endpoint WebRTC antes de provisioná-lo."""
    senha = secrets.token_urlsafe(24)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("UPDATE agentes SET senha_sip = ? WHERE id = ?", (senha, agent_id))
        await db.commit()
    await regenerate_pjsip_agents_conf()
    return await get_agent(agent_id)


async def _next_extensao() -> str:
    """Próxima extensão livre no padrão agentN (usada no self-cadastro)."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT extensao FROM agentes") as cur:
            existentes = {row[0] for row in await cur.fetchall()}
    n = 1
    while f"agent{n}" in existentes:
        n += 1
    return f"agent{n}"


async def create_agent(nome: str, extensao: str, numero: str = "", creci: str = "") -> dict:
    validar_nome(nome)
    validar_extensao(extensao)
    senha = secrets.token_urlsafe(9)
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip, numero, creci) VALUES (?, ?, ?, ?, ?)",
            (nome, extensao, senha, numero, creci)
        )
        await db.commit()
        agent_id = cur.lastrowid
    await regenerate_pjsip_agents_conf()
    return await get_agent(agent_id)


async def create_attendant_position(nome: str, criado_por: str) -> tuple[dict, str]:
    """Cria uma posição fixa de atendimento e sua chave de ativação.

    A chave é devolvida apenas nesta chamada; no banco fica exclusivamente
    seu hash. A posição pertence ao computador que a ativar, não à pessoa
    que estiver sentada nele.
    """
    validar_nome(nome)
    extensao = await _next_extensao()
    validar_extensao(extensao)
    senha_sip = secrets.token_urlsafe(24)
    token = _new_activation_token()
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            """INSERT INTO agentes (nome, extensao, senha_sip, role, aprovado,
               activation_token_hash, activation_token_created_at, criado_por)
               VALUES (?, ?, ?, 'atendente', 1, ?, CURRENT_TIMESTAMP, ?)""",
            (nome, extensao, senha_sip, _token_hash(token), criado_por),
        )
        await db.commit()
        agent_id = cur.lastrowid
    await regenerate_pjsip_agents_conf()
    return (await get_agent(agent_id), token)


async def regenerate_attendant_token(agent_id: int) -> tuple[dict | None, str | None]:
    token = _new_activation_token()
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT role FROM agentes WHERE id = ?", (agent_id,)) as cur:
            row = await cur.fetchone()
        if not row or row[0] != "atendente":
            return None, None
        await db.execute(
            """UPDATE agentes SET activation_token_hash = ?,
               activation_token_created_at = CURRENT_TIMESTAMP, status = 'offline'
               WHERE id = ?""",
            (_token_hash(token), agent_id),
        )
        # A chave nova derruba imediatamente a sessão da estação anterior.
        await db.execute("DELETE FROM sessions WHERE tipo = 'atendente' AND agent_id = ?", (agent_id,))
        await db.commit()
    return await get_agent(agent_id), token


async def activate_attendant_position(agent_id: int, token: str) -> dict | None:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM agentes WHERE id = ?", (agent_id,)) as cur:
            row = await cur.fetchone()
        if (not row or row["role"] != "atendente" or not row["ativo"]
                or not row["activation_token_hash"]
                or not secrets.compare_digest(row["activation_token_hash"], _token_hash(token))):
            return None
    # Rotaciona a credencial SIP ao assumir a posição, derrubando um navegador
    # antigo que ainda conheça a credencial anterior.
    return await rotate_agent_sip_password(agent_id)


async def update_agent(agent_id: int, *, nome: str | None = None, ativo: bool | None = None,
                        aprovado: bool | None = None, role: str | None = None,
                        numero: str | None = None, creci: str | None = None) -> dict | None:
    fields, values = [], []
    if nome is not None:
        validar_nome(nome)
        fields.append("nome = ?")
        values.append(nome)
    if ativo is not None:
        fields.append("ativo = ?")
        values.append(1 if ativo else 0)
    if aprovado is not None:
        fields.append("aprovado = ?")
        values.append(1 if aprovado else 0)
    if role is not None and role in ("atendente", "gerente"):
        fields.append("role = ?")
        values.append(role)
    if numero is not None:
        fields.append("numero = ?")
        values.append(numero)
    if creci is not None:
        fields.append("creci = ?")
        values.append(creci)
    if not fields:
        return await get_agent(agent_id)

    values.append(agent_id)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(f"UPDATE agentes SET {', '.join(fields)} WHERE id = ?", values)
        await db.commit()
    await regenerate_pjsip_agents_conf()
    return await get_agent(agent_id)


async def delete_agent(agent_id: int):
    async with aiosqlite.connect(DB_PATH) as db:
        # A sessão não pode sobreviver ao cadastro removido. Sem isso uma
        # estação já autenticada continuaria com um token órfão até expirar.
        await db.execute(
            "DELETE FROM sessions WHERE agent_id = ? AND tipo IN ('corretor', 'atendente')",
            (agent_id,),
        )
        # Histórico ligado diretamente à posição removida não deve deixar
        # referência órfã ao atendente excluído.
        await db.execute("DELETE FROM chamadas WHERE corretor_id = ?", (agent_id,))
        # A escala dedicada não pode apontar para uma posição removida: a
        # campanha ficaria com capacidade zero e sem agente para rotear.
        await db.execute("DELETE FROM campaign_agents WHERE agent_id = ?", (agent_id,))
        await db.execute("DELETE FROM agentes WHERE id = ?", (agent_id,))
        await db.commit()
    await regenerate_pjsip_agents_conf()


async def set_agent_status(agent_id: int, status: str):
    if status not in VALID_STATUS:
        return
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("UPDATE agentes SET status = ? WHERE id = ?", (status, agent_id))
        await db.commit()


async def heartbeat_agent(agent_id: int):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE agentes SET ultimo_heartbeat = CURRENT_TIMESTAMP WHERE id = ?",
            (agent_id,)
        )
        await db.commit()


# ─── Quantidade de corretores ativos para atendimento ─────────────────────
# Controla quantos dos corretores cadastrados entram de fato na rotação
# de distribuição de chamadas (o resto fica de fora mesmo que 'ativo=1').

async def get_agentes_ativos_count() -> int:
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT value FROM settings WHERE key = 'AGENTES_ATIVOS'"
        ) as cur:
            row = await cur.fetchone()
            if row and row[0]:
                return int(row[0])
    return SEED_TOTAL_AGENTES


async def get_sip_trunk_channels() -> int:
    """Quantos canais simultâneos o trunk SIP contratado permite — teto real
    para AGENTES_ATIVOS, configurado pelo superadmin em Configurações.
    Enquanto o superadmin não configurar esse valor explicitamente, não há
    teto nenhum (equivale ao total de corretores cadastrados) — nunca
    limitamos silenciosamente um valor que o admin não escolheu."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT value FROM settings WHERE key = 'SIP_TRUNK_CHANNELS'"
        ) as cur:
            row = await cur.fetchone()
            if row and row[0]:
                return int(row[0])
    return SEED_TOTAL_AGENTES


async def set_agentes_ativos_count(n: int) -> int:
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT COUNT(*) FROM agentes WHERE role = 'atendente' AND ativo = 1 "
            "AND activation_token_hash IS NOT NULL"
        ) as cur:
            (max_n,) = await cur.fetchone()
        canais = await get_sip_trunk_channels()
        n = max(0, min(n, max_n or SEED_TOTAL_AGENTES, canais))
        await db.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('AGENTES_ATIVOS', ?)",
            (str(n),)
        )
        await db.commit()
    return n


# ─── Escala dedicada por campanha ──────────────────────────────────────────
# Uma campanha pode reservar agentes específicos. Sem nenhum selecionado ela
# usa a escala global (AGENTES_ATIVOS) — o padrão e o comportamento histórico
# do discador. Toda função abaixo trata "conjunto vazio" como "escala global",
# de forma que nenhuma campanha existente muda de comportamento.

async def get_campaign_agent_ids(campaign_id: int) -> set[int]:
    """Agentes dedicados à campanha; conjunto vazio significa escala global."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT agent_id FROM campaign_agents WHERE campaign_id = ?",
            (campaign_id,),
        ) as cur:
            return {int(row[0]) for row in await cur.fetchall()}


async def set_campaign_agents(campaign_id: int, agent_ids) -> set[int]:
    """Substitui a escala dedicada da campanha. Lista vazia volta ao global.

    Só aceita posições de atendimento ativáveis: um id inválido é recusado
    inteiro em vez de ser descartado em silêncio, senão o operador acharia
    que reservou um agente que a campanha nunca vai usar.
    """
    pedidos = {int(a) for a in (agent_ids or [])}
    async with aiosqlite.connect(DB_PATH) as db:
        validos: set[int] = set()
        if pedidos:
            placeholders = ",".join("?" * len(pedidos))
            async with db.execute(
                f"SELECT id FROM agentes WHERE id IN ({placeholders}) "
                "AND ativo = 1 AND aprovado = 1 AND role = 'atendente' "
                "AND activation_token_hash IS NOT NULL",
                tuple(sorted(pedidos)),
            ) as cur:
                validos = {int(row[0]) for row in await cur.fetchall()}
            invalidos = pedidos - validos
            if invalidos:
                raise ValidationError(
                    "Posições inexistentes ou não ativáveis: "
                    + ", ".join(str(i) for i in sorted(invalidos))
                )
        await db.execute(
            "DELETE FROM campaign_agents WHERE campaign_id = ?", (campaign_id,)
        )
        if validos:
            await db.executemany(
                "INSERT INTO campaign_agents (campaign_id, agent_id) VALUES (?, ?)",
                [(campaign_id, agent_id) for agent_id in sorted(validos)],
            )
        await db.commit()
    return validos


async def get_agent_campaign_ids(agent_id: int) -> set[int]:
    """Campanhas em que este agente é escala dedicada (inverso de get_campaign_agent_ids)."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT campaign_id FROM campaign_agents WHERE agent_id = ?",
            (agent_id,),
        ) as cur:
            return {int(row[0]) for row in await cur.fetchall()}


async def get_all_campaign_agent_ids() -> dict[int, list[int]]:
    """Escala dedicada de todas as campanhas, para listagem no painel."""
    escalas: dict[int, list[int]] = {}
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT campaign_id, agent_id FROM campaign_agents "
            "ORDER BY campaign_id, agent_id"
        ) as cur:
            for campaign_id, agent_id in await cur.fetchall():
                escalas.setdefault(int(campaign_id), []).append(int(agent_id))
    return escalas


async def count_agents_in_service(allowed_ids: set[int]) -> int:
    """Quantos dos agentes dedicados estão realmente de plantão.

    Conta apenas `livre`/`em_chamada`: uma posição offline ou pausada não é
    capacidade. Sem isso a campanha continuaria discando contra uma escala que
    não pode atender e queimaria os leads como `sem_agente`.
    """
    if not allowed_ids:
        return 0
    placeholders = ",".join("?" * len(allowed_ids))
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            f"SELECT COUNT(*) FROM agentes WHERE id IN ({placeholders}) "
            "AND ativo = 1 AND aprovado = 1 AND role = 'atendente' "
            "AND activation_token_hash IS NOT NULL "
            "AND status IN ('livre', 'em_chamada')",
            tuple(sorted(allowed_ids)),
        ) as cur:
            (total,) = await cur.fetchone()
    return int(total or 0)


async def _inflight_outras_campanhas(campaign_id: int) -> int:
    """Ligações abertas pelas demais campanhas, para respeitar o trunk."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT COUNT(*) FROM contacts WHERE campaign_id != ? "
            "AND status IN ('calling', 'em_atendimento')",
            (campaign_id,),
        ) as cur:
            (total,) = await cur.fetchone()
    return int(total or 0)


async def get_campaign_capacity(campaign_id: int) -> int:
    """Quantas ligações simultâneas esta campanha pode manter abertas.

    Campanha sem escala dedicada devolve `AGENTES_ATIVOS`, igual a sempre.
    O teto do trunk desconta apenas o que as *outras* campanhas ocupam: com
    uma campanha só no ar — o uso corrente — o resultado é idêntico ao
    anterior, e o limite só aparece quando duas campanhas disputam os canais.
    """
    allowed_ids = await get_campaign_agent_ids(campaign_id)
    if allowed_ids:
        capacidade = await count_agents_in_service(allowed_ids)
    else:
        capacidade = await get_agentes_ativos_count()
    canais = await get_sip_trunk_channels()
    ocupados = await _inflight_outras_campanhas(campaign_id)
    return max(0, min(capacidade, canais - ocupados))


async def get_available_agent() -> dict | None:
    """Primeiro corretor livre, dentro do limite de corretores ativos (por ordem de id)."""
    limite = await get_agentes_ativos_count()
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM agentes WHERE ativo = 1 AND aprovado = 1 AND role = 'atendente' "
            "AND activation_token_hash IS NOT NULL ORDER BY id LIMIT ?", (limite,)
        ) as cur:
            candidatos = await cur.fetchall()
    for row in candidatos:
        if row["status"] == "livre":
            return dict(row)
    return None


async def claim_available_agent(exclude_ids: set[int] | None = None,
                                allowed_ids: set[int] | None = None) -> dict | None:
    """Reserva atomicamente o próximo corretor livre no rodízio.

    O cursor só é avançado quando o corretor atende, por
    ``mark_agent_routed``. Assim, uma chamada não atendida ainda pode tentar os
    demais corretores sem conceder a vez a quem não chegou a atender.

    ``allowed_ids`` restringe o rodízio à escala dedicada de uma campanha.
    Vazio ou ``None`` mantém a consulta global original — a reserva atômica
    (BEGIN IMMEDIATE + UPDATE condicional) é a mesma nos dois caminhos.
    """
    exclude_ids = exclude_ids or set()
    base_query = (
        "SELECT * FROM agentes WHERE ativo = 1 AND aprovado = 1 AND role = 'atendente' "
        "AND activation_token_hash IS NOT NULL AND status = 'livre'"
    )
    if allowed_ids:
        # A escala dedicada já é o limite da campanha; o teto global
        # AGENTES_ATIVOS não pode encurtá-la ainda mais.
        placeholders = ",".join("?" * len(allowed_ids))
        query = f"{base_query} AND id IN ({placeholders}) ORDER BY id"
        params = tuple(sorted(allowed_ids))
    else:
        query = f"{base_query} ORDER BY id LIMIT ?"
        params = (await get_agentes_ativos_count(),)
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute(query, params) as cur:
            rows = await cur.fetchall()
        async with db.execute(
            "SELECT value FROM settings WHERE key = 'LAST_ROUTED_AGENT_ID'"
        ) as cur:
            cursor_row = await cur.fetchone()
        try:
            last_routed_id = int(cursor_row["value"]) if cursor_row else 0
        except (TypeError, ValueError):
            last_routed_id = 0

        eligible = [
            candidate for candidate in rows
            if candidate["status"] == "livre" and candidate["id"] not in exclude_ids
        ]
        # Primeiro os IDs posteriores ao último atendimento; ao chegar ao fim,
        # continua do início. Agentes ocupados/pausados/offline são ignorados.
        eligible.sort(key=lambda candidate: (candidate["id"] <= last_routed_id, candidate["id"]))
        row = eligible[0] if eligible else None
        if not row:
            await db.commit()
            return None
        result = await db.execute(
            "UPDATE agentes SET status = 'em_chamada' WHERE id = ? AND status = 'livre'",
            (row["id"],),
        )
        await db.commit()
        return dict(row) if result.rowcount == 1 else None


async def mark_agent_routed(agent_id: int):
    """Registra quem atendeu por último para o próximo giro do rodízio."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('LAST_ROUTED_AGENT_ID', ?)",
            (str(agent_id),),
        )
        await db.commit()


async def is_agent_sip_online(extensao: str) -> bool:
    """Confirma no próprio Asterisk se o WebRTC do canal está registrado.

    O heartbeat HTTP só prova que a página foi aberta; ele não prova que o
    REGISTER SIP terminou. A campanha só pode usar um canal cujo endpoint ARI
    esteja efetivamente online.
    """
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{ARI_BASE}/endpoints/PJSIP/{extensao}",
                auth=aiohttp.BasicAuth(ARI_USER, ARI_PASS),
                timeout=aiohttp.ClientTimeout(total=3),
            ) as response:
                if response.status != 200:
                    return False
                endpoint = await response.json()
                return endpoint.get("state") == "online"
    except (aiohttp.ClientError, asyncio.TimeoutError):
        return False


async def has_online_available_agent(
    allowed_ids: set[int] | None = None, include_paused: bool = False,
) -> bool:
    """Há uma posição livre, dentro do limite contratado, e registrada SIP?

    ``allowed_ids`` restringe a checagem à escala dedicada da campanha; vazio
    ou ``None`` mantém a verificação global original. ``include_paused``
    também aceita agente pausado — só faz sentido para a escala dedicada,
    onde retomar a campanha deve poder reativar o próprio atendente pausado
    (o chamador é responsável por devolvê-lo a 'livre' em seguida).
    """
    status_filter = "status IN ('livre', 'pausado')" if include_paused else "status = 'livre'"
    base_query = (
        "SELECT extensao FROM agentes WHERE ativo = 1 AND aprovado = 1 "
        "AND role = 'atendente' AND activation_token_hash IS NOT NULL "
        f"AND {status_filter}"
    )
    if allowed_ids:
        placeholders = ",".join("?" * len(allowed_ids))
        query = f"{base_query} AND id IN ({placeholders}) ORDER BY id"
        params = tuple(sorted(allowed_ids))
    else:
        query = f"{base_query} ORDER BY id LIMIT ?"
        params = (await get_agentes_ativos_count(),)
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(query, params) as cur:
            candidatos = await cur.fetchall()
    for candidato in candidatos:
        if await is_agent_sip_online(candidato["extensao"]):
            return True
    return False


# ─── Geração de config PJSIP + reload ──────────────────────────────────────

AGENT_BLOCK = """; --- {nome} ---
[{extensao}](agente-template)
auth = {extensao}_auth
aors = {extensao}

[{extensao}_auth]
type = auth
auth_type = userpass
username = {extensao}
password = {senha_sip}

[{extensao}]
type = aor
max_contacts = 1
remove_existing = yes
remove_unavailable = yes
; Navegadores WebRTC não respondem ao OPTIONS de qualify de forma estável.
; A validade do contato é acompanhada pelo REGISTER/heartbeat HTTP.
qualify_frequency = 0
"""


async def regenerate_pjsip_agents_conf():
    agentes = await get_agents()
    linhas = [
        "; Gerado automaticamente por backend/agents.py — NÃO EDITAR À MÃO.",
        "; Reescrito a cada criação/edição/remoção de corretor via API.",
        "",
    ]
    for a in agentes:
        if not a["ativo"] or not a["aprovado"]:
            continue
        # Última linha de defesa (OA-SEC-01): nunca escrever no pjsip_agents.conf
        # um registro cujo nome/extensão não passe na validação, mesmo que ele
        # tenha entrado no banco antes desta checagem existir.
        try:
            validar_nome(a["nome"])
            validar_extensao(a["extensao"])
        except ValidationError as exc:
            print(f"[agents] pulando agente id={a['id']} do pjsip_agents.conf: {exc}", flush=True)
            continue
        linhas.append(AGENT_BLOCK.format(**a))
    os.makedirs(ASTERISK_CONF_DIR, exist_ok=True)
    # O Asterisk monta pjsip_agents.conf como um arquivo individual. Trocar o
    # arquivo com os.replace() muda o inode no host, mas o bind mount continua
    # apontando para o inode antigo e recarrega credenciais SIP desatualizadas.
    # Reescrever o mesmo arquivo preserva o inode visto pelos dois containers.
    with open(PJSIP_AGENTS_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(linhas))
        f.flush()
        os.fsync(f.fileno())
    await reload_pjsip_module()


async def reload_pjsip_module():
    """Recarrega PJSIP via AMI para aplicar o arquivo de endpoints gerado.

    O endpoint ARI de módulos apenas *carrega* um módulo que esteja parado;
    ele não executa ``pjsip reload``. Isso deixava a senha WebRTC renovada no
    banco diferente da senha que o Asterisk mantinha em memória.
    """
    writer = None
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(ASTERISK_HOST, AMI_PORT), timeout=5
        )
        # A saudação inicial do AMI é uma única linha (sem linha em branco).
        await asyncio.wait_for(reader.readline(), timeout=5)
        writer.write(
            f"Action: Login\r\nUsername: {ARI_USER}\r\nSecret: {ARI_PASS}\r\nEvents: off\r\n\r\n".encode()
        )
        await writer.drain()
        login = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5)
        if b"Response: Success" not in login:
            raise RuntimeError("autenticação AMI recusada")
        writer.write(b"Action: Command\r\nCommand: pjsip reload\r\n\r\n")
        await writer.drain()
        response = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10)
        if b"Response: Error" in response:
            raise RuntimeError("comando pjsip reload recusado")
    except Exception as e:
        print(f"[agents] falha ao recarregar pjsip: {e}")
        raise
    finally:
        if writer:
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass


# ─── Fila ACD (modo multi) ──────────────────────────────────────────────────

async def pause_agent_queue(extensao: str, paused: bool):
    """Pausa/despausa corretor na fila via ARI."""
    action = "true" if paused else "false"
    url = f"{ARI_BASE}/queues/fila_atendimento/members/PJSIP/{extensao}"
    auth = aiohttp.BasicAuth(ARI_USER, ARI_PASS)
    async with aiohttp.ClientSession() as session:
        await session.put(url, json={"paused": action}, auth=auth)
