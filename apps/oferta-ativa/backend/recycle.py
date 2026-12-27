"""Reciclagem de contatos — volta números elegíveis para a fila `pending`.

Regras (configuráveis em settings / .env):
- RECYCLE_MAX_TENTATIVAS: teto de tentativas por contato (default 3)
- RECYCLE_COOLDOWN_HOURS: intervalo mínimo desde a última tentativa (default 2)

Status recicláveis: no_answer, sem_agente, error, machine/caixa_postal
(e equivalentes históricos). Contatos `answered`/`atendeu`/`descartado`
e quem já bateu o limite de tentativas NÃO voltam à fila.
"""

from __future__ import annotations

import os

import aiosqlite

from models import DB_PATH, get_setting_int

RECYCLE_STATUSES = (
    "no_answer",
    "sem_agente",
    "error",
    "machine",
    "caixa_postal",
    "busy",
)

DEFAULT_MAX_TENTATIVAS = int(os.getenv("RECYCLE_MAX_TENTATIVAS", "3"))
DEFAULT_COOLDOWN_HOURS = int(os.getenv("RECYCLE_COOLDOWN_HOURS", "2"))


async def get_recycle_config() -> dict:
    max_tentativas = await get_setting_int("RECYCLE_MAX_TENTATIVAS", DEFAULT_MAX_TENTATIVAS)
    cooldown = await get_setting_int("RECYCLE_COOLDOWN_HOURS", DEFAULT_COOLDOWN_HOURS)
    return {
        "max_tentativas": max(1, min(20, max_tentativas)),
        "cooldown_hours": max(0, min(168, cooldown)),
    }


async def reciclar_contato(
    campaign_id: int,
    contact_id: int,
    *,
    ignore_cooldown: bool = False,
) -> dict:
    """Recicla um único contato. Retorna {ok} ou {error}."""
    cfg = await get_recycle_config()
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT id, status, tentativas, called_at FROM contacts "
            "WHERE id = ? AND campaign_id = ?",
            (contact_id, campaign_id),
        ) as cur:
            row = await cur.fetchone()
        if not row:
            return {"error": "Contato não encontrado"}
        if row["status"] not in RECYCLE_STATUSES and row["status"] != "pending":
            return {"error": f"Status '{row['status']}' não é reciclável"}
        tentativas = int(row["tentativas"] or 0)
        if tentativas >= cfg["max_tentativas"]:
            return {
                "error": f"Limite de {cfg['max_tentativas']} tentativas atingido",
                "tentativas": tentativas,
            }
        if not ignore_cooldown and cfg["cooldown_hours"] > 0 and row["called_at"]:
            async with db.execute(
                "SELECT CASE WHEN datetime(?) > datetime('now', ?) THEN 1 ELSE 0 END",
                (row["called_at"], f"+{cfg['cooldown_hours']} hours"),
            ) as cur:
                (ainda_em_cooldown,) = await cur.fetchone()
            if ainda_em_cooldown:
                return {
                    "error": f"Aguarde {cfg['cooldown_hours']}h desde a última tentativa",
                    "cooldown_hours": cfg["cooldown_hours"],
                }

        await db.execute(
            """UPDATE contacts
               SET status = 'pending',
                   result = NULL,
                   proxima_tentativa = NULL
               WHERE id = ? AND campaign_id = ?""",
            (contact_id, campaign_id),
        )
        await db.commit()
    return {"ok": True, "id": contact_id}


async def reciclar_campanha(
    campaign_id: int,
    *,
    statuses: list[str] | None = None,
    ignore_cooldown: bool = False,
    force_immediate: bool = True,
) -> dict:
    """Recicla em lote os contatos elegíveis da campanha.

    force_immediate=True (default do botão admin): zera proxima_tentativa
    e ignora cooldown — o operador pediu retorno agora.
    ignore_cooldown=False + force_immediate=False: só recicla quem já
    passou do cooldown (uso futuro de auto-reciclagem).
    """
    cfg = await get_recycle_config()
    allowed = tuple(s for s in (statuses or RECYCLE_STATUSES) if s in RECYCLE_STATUSES)
    if not allowed:
        return {"error": "Nenhum status reciclável informado", "reciclados": 0}

    placeholders = ",".join("?" * len(allowed))
    params: list = [campaign_id, cfg["max_tentativas"], *allowed]

    cooldown_clause = ""
    if not force_immediate and not ignore_cooldown and cfg["cooldown_hours"] > 0:
        cooldown_clause = (
            " AND (called_at IS NULL OR called_at <= datetime('now', ?))"
        )
        params.append(f"-{cfg['cooldown_hours']} hours")

    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            f"""UPDATE contacts
                SET status = 'pending',
                    result = NULL,
                    proxima_tentativa = NULL
                WHERE campaign_id = ?
                  AND COALESCE(tentativas, 0) < ?
                  AND status IN ({placeholders})
                  {cooldown_clause}""",
            params,
        )
        reciclados = cur.rowcount
        await db.commit()

        async with db.execute(
            f"""SELECT COUNT(*) FROM contacts
                WHERE campaign_id = ?
                  AND COALESCE(tentativas, 0) >= ?
                  AND status IN ({placeholders})""",
            [campaign_id, cfg["max_tentativas"], *allowed],
        ) as cur2:
            (bloqueados_limite,) = await cur2.fetchone()

    return {
        "ok": True,
        "reciclados": reciclados,
        "bloqueados_limite": bloqueados_limite,
        "max_tentativas": cfg["max_tentativas"],
        "cooldown_hours": cfg["cooldown_hours"],
    }


async def contatos_elegiveis_para_discagem(db, campaign_id: int, limit: int) -> list:
    """Contatos pending prontos para discar (respeita cooldown e teto)."""
    cfg = await get_recycle_config()
    async with db.execute(
        """SELECT * FROM contacts
           WHERE campaign_id = ?
             AND status = 'pending'
             AND COALESCE(tentativas, 0) < ?
             AND (proxima_tentativa IS NULL
                  OR proxima_tentativa <= datetime('now'))
           -- Completa a primeira passagem da lista antes de rediscagens.
           -- Dentro de cada passagem, preserva a ordem original de importação.
           ORDER BY COALESCE(tentativas, 0), id
           LIMIT ?""",
        (campaign_id, cfg["max_tentativas"], limit),
    ) as cur:
        return await cur.fetchall()
