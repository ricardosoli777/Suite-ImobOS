"""Visão sanitizada da atividade para a tela do atendente.

Este módulo é deliberadamente somente leitura: ele não importa o discador,
o roteador ou os agentes e nunca participa do fluxo de uma chamada.
"""

import aiosqlite

from models import DB_PATH


def mask_phone(phone: str) -> str:
    """Mantém apenas DDD, primeiro dígito e quatro últimos dígitos visíveis."""
    digits = "".join(char for char in (phone or "") if char.isdigit())
    if digits.startswith("55") and len(digits) in (12, 13):
        digits = digits[2:]
    if len(digits) < 8:
        return "Número protegido"

    ddd = digits[:2] if len(digits) >= 10 else ""
    local = digits[2:] if ddd else digits
    if len(local) >= 9:
        masked_local = f"{local[0]}****-{local[-4:]}"
    else:
        masked_local = f"****-{local[-4:]}"
    return f"({ddd}) {masked_local}" if ddd else masked_local


async def get_activity_snapshot(agent_id: int | None = None) -> dict:
    """Retorna um retrato sanitizado da campanha visível ao atendente.

    Todas as consultas usam o estado que o fluxo operacional já persistiu.
    ``PRAGMA query_only`` impede escritas acidentais nesta conexão.

    Quando ``agent_id`` é informado, entram somente campanhas que usam a
    escala global (nenhum agente dedicado) ou que incluem explicitamente esse
    atendente. Assim, uma campanha dedicada a outra posição nunca contamina o
    nome, o odômetro ou os totais exibidos nesta tela.
    """
    empty = {
        "has_campaign": False,
        "campaign_id": None,
        "campaign_name": "",
        "campaign_status": None,
        "campaign_active": False,
        "campaign_started_at": None,
        "campaign_elapsed_seconds": 0,
        "dialing_count": 0,
        "dialing": [],
        "recent": [],
        "realizadas": 0,
        "atendidas": 0,
        "caixas_postais": 0,
        "nao_atendidas": 0,
        "agent_paused": False,
    }

    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("PRAGMA query_only = ON")
        agent_paused = False
        if agent_id is not None:
            async with db.execute("SELECT status FROM agentes WHERE id = ?", (agent_id,)) as cur:
                agent_row = await cur.fetchone()
                agent_paused = bool(agent_row and agent_row[0] == "pausado")

        visibility_clause = ""
        params: tuple = ()
        if agent_id is not None:
            visibility_clause = (
                "WHERE (EXISTS (SELECT 1 FROM campaign_agents own "
                "WHERE own.campaign_id = campaigns.id AND own.agent_id = ?) "
                "OR NOT EXISTS (SELECT 1 FROM campaign_agents assigned "
                "WHERE assigned.campaign_id = campaigns.id)) "
            )
            params = (agent_id,)

        async with db.execute(
            "SELECT id, name, status, started_at, "
            "COALESCE(active_elapsed_seconds, 0) + "
            "CASE WHEN status = 'running' AND active_since IS NOT NULL "
            "THEN MAX(0, strftime('%s', 'now') - strftime('%s', active_since)) ELSE 0 END "
            "AS campaign_elapsed_seconds "
            "FROM campaigns " + visibility_clause +
            "ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END, id DESC LIMIT 1",
            params,
        ) as cur:
            campaign = await cur.fetchone()
        empty["agent_paused"] = agent_paused
        if not campaign:
            return empty

        campaign_id = campaign["id"]
        empty["campaign_status"] = campaign["status"]
        async with db.execute(
            "SELECT phone FROM contacts "
            "WHERE campaign_id = ? AND status = 'calling' "
            "ORDER BY called_at DESC, id DESC LIMIT 10",
            (campaign_id,),
        ) as cur:
            dialing = [
                {"phone": mask_phone(row["phone"])}
                for row in await cur.fetchall()
            ]

        async with db.execute(
            "SELECT c.phone FROM chamadas ch "
            "JOIN contacts c ON c.id = ch.contato_id "
            "WHERE ch.campanha_id = ? "
            "ORDER BY ch.id DESC LIMIT 10",
            (campaign_id,),
        ) as cur:
            recent = [
                {"phone": mask_phone(row["phone"])}
                for row in await cur.fetchall()
            ]

        async with db.execute(
            "SELECT COUNT(*) FROM contacts "
            "WHERE campaign_id = ? AND status = 'calling'",
            (campaign_id,),
        ) as cur:
            (dialing_count,) = await cur.fetchone()

        async with db.execute(
            "SELECT COUNT(*), "
            "SUM(CASE WHEN resultado = 'atendeu' THEN 1 ELSE 0 END), "
            "SUM(CASE WHEN resultado = 'caixa_postal' THEN 1 ELSE 0 END), "
            "SUM(CASE WHEN resultado IN ('nao_atendeu', 'no_answer') THEN 1 ELSE 0 END) "
            "FROM chamadas WHERE campanha_id = ?",
            (campaign_id,),
        ) as cur:
            realizadas, atendidas, caixas_postais, nao_atendidas = await cur.fetchone()

    return {
        "has_campaign": True,
        "campaign_id": campaign["id"],
        "campaign_name": campaign["name"] or f"Campanha #{campaign['id']}",
        "campaign_active": campaign["status"] == "running",
        "campaign_started_at": campaign["started_at"],
        "campaign_elapsed_seconds": campaign["campaign_elapsed_seconds"] or 0,
        "dialing_count": dialing_count or 0,
        "dialing": dialing,
        "recent": recent,
        "realizadas": realizadas or 0,
        "atendidas": atendidas or 0,
        "caixas_postais": caixas_postais or 0,
        "nao_atendidas": nao_atendidas or 0,
        "agent_paused": agent_paused,
    }
