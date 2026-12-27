"""Recuperação de estado preso após crash/restart do backend ou Asterisk.

Sem isso, contatos ficam em `calling`/`em_atendimento` e corretores em
`em_chamada` para sempre — a campanha para de discar e ninguém atende.
"""

from __future__ import annotations

import os

import aiosqlite

from models import DB_PATH

# Contato "em voo" há mais de N minutos é considerado órfão.
STALE_CONTACT_MINUTES = int(os.getenv("STALE_CONTACT_MINUTES", "15"))
# Corretor sem heartbeat há mais de N minutos volta para offline.
STALE_AGENT_MINUTES = int(os.getenv("STALE_AGENT_MINUTES", "5"))


async def recover_stale_state() -> dict:
    """Limpa contatos e agentes presos. Seguro chamar no startup e no cleanup."""
    contacts_reset = 0
    agents_reset = 0
    chamadas_fechadas = 0

    async with aiosqlite.connect(DB_PATH) as db:
        # Contatos presos em calling / em_atendimento
        cur = await db.execute(
            f"""UPDATE contacts
                SET status = 'no_answer',
                    result = 'stale_recovery'
                WHERE status IN ('calling', 'em_atendimento')
                  AND (
                    called_at IS NULL
                    OR called_at < datetime('now', '-{STALE_CONTACT_MINUTES} minutes')
                  )"""
        )
        contacts_reset = cur.rowcount

        # Fecha chamadas abertas dos contatos que acabamos de resetar
        cur2 = await db.execute(
            """UPDATE chamadas
               SET resultado = 'stale_recovery',
                   finalizada_em = CURRENT_TIMESTAMP
               WHERE finalizada_em IS NULL
                 AND contato_id IN (
                   SELECT id FROM contacts WHERE result = 'stale_recovery'
                 )"""
        )
        chamadas_fechadas = cur2.rowcount

        # Corretores em_chamada/livre sem heartbeat recente → offline
        cur3 = await db.execute(
            f"""UPDATE agentes
                SET status = 'offline'
                WHERE status IN ('em_chamada', 'livre', 'pausado')
                  AND (
                    ultimo_heartbeat IS NULL
                    OR ultimo_heartbeat < datetime('now', '-{STALE_AGENT_MINUTES} minutes')
                  )"""
        )
        agents_reset = cur3.rowcount
        await db.commit()

    return {
        "contacts_reset": contacts_reset,
        "agents_reset": agents_reset,
        "chamadas_fechadas": chamadas_fechadas,
    }
