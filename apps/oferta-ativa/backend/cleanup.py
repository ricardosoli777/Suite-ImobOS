"""
Cronjob de limpeza — roda dentro do próprio processo do backend (não
precisa de cron do sistema operacional nem de container extra). A cada
CLEANUP_INTERVAL_HOURS horas, apaga:
- Chamadas (`chamadas`) com mais de RETENTION_DAYS_CHAMADAS dias.
- Contatos de campanhas FINALIZADAS com mais de RETENTION_DAYS_CAMPANHAS
  dias (não mexe em campanha rodando/pausada, só finished).
- Campanhas finalizadas e vazias (sem contato nenhum) com mais de
  RETENTION_DAYS_CAMPANHAS dias.
- Sessões expiradas.
- Estado preso (contatos/agentes órfãos) via recovery.recover_stale_state.

Tudo configurável via .env; default é bem folgado (180/365 dias) pra
não apagar nada por engano num deploy que não configurou isso.
"""

import asyncio
import os

import aiosqlite

from models import DB_PATH

RETENTION_DAYS_CHAMADAS = int(os.getenv("RETENTION_DAYS_CHAMADAS", "365"))
RETENTION_DAYS_CAMPANHAS = int(os.getenv("RETENTION_DAYS_CAMPANHAS", "180"))
CLEANUP_INTERVAL_HOURS = int(os.getenv("CLEANUP_INTERVAL_HOURS", "24"))


async def run_cleanup_once() -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        cur1 = await db.execute(
            f"DELETE FROM chamadas WHERE finalizada_em IS NOT NULL "
            f"AND finalizada_em < datetime('now', '-{RETENTION_DAYS_CHAMADAS} days')"
        )
        chamadas_removidas = cur1.rowcount

        cur2 = await db.execute(
            f"""DELETE FROM contacts WHERE campaign_id IN (
                    SELECT id FROM campaigns
                    WHERE status = 'finished'
                    AND created_at < datetime('now', '-{RETENTION_DAYS_CAMPANHAS} days')
                )"""
        )
        contatos_removidos = cur2.rowcount

        cur3 = await db.execute(
            f"""DELETE FROM campaigns WHERE status = 'finished'
                AND created_at < datetime('now', '-{RETENTION_DAYS_CAMPANHAS} days')
                AND id NOT IN (SELECT DISTINCT campaign_id FROM contacts WHERE campaign_id IS NOT NULL)"""
        )
        campanhas_removidas = cur3.rowcount

        # A escala dedicada não pode sobreviver à campanha que a definiu.
        # A varredura por órfãos é independente da ordem dos DELETEs acima e
        # também limpa resíduos de remoções anteriores ao recurso existir.
        cur4 = await db.execute(
            "DELETE FROM campaign_agents "
            "WHERE campaign_id NOT IN (SELECT id FROM campaigns)"
        )
        escalas_removidas = cur4.rowcount

        await db.commit()

    sessoes_removidas = 0
    try:
        import auth

        sessoes_removidas = await auth.purge_expired_sessions()
    except Exception as e:
        print(f"[cleanup] purge sessions: {e}")

    recovery_stats = {}
    try:
        from recovery import recover_stale_state

        recovery_stats = await recover_stale_state()
    except Exception as e:
        print(f"[cleanup] recovery: {e}")

    return {
        "chamadas_removidas": chamadas_removidas,
        "contatos_removidos": contatos_removidos,
        "campanhas_removidas": campanhas_removidas,
        "escalas_removidas": escalas_removidas,
        "sessoes_removidas": sessoes_removidas,
        **{f"recovery_{k}": v for k, v in recovery_stats.items()},
    }


async def run_cleanup_loop():
    # Recovery leve a cada ciclo curto no início; limpeza pesada no intervalo configurado.
    while True:
        try:
            resultado = await run_cleanup_once()
            if any(v for v in resultado.values() if v):
                print(f"[cleanup] {resultado}")
        except Exception as e:
            print(f"[cleanup] erro: {e}")
        await asyncio.sleep(CLEANUP_INTERVAL_HOURS * 3600)
