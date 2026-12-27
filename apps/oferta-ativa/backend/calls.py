"""
Registro de chamadas (tabela `chamadas`) — uma linha por tentativa de
discagem. É a fonte das métricas de campanha (discadas/atendidas/não
atendidas/sem agente/descartadas) e do que o cronjob de limpeza
(backend/cleanup.py) varre por idade.
"""

from datetime import datetime
import os

import aiosqlite

from models import DB_PATH


async def criar_chamada(contato_id: int, campanha_id: int) -> int:
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO chamadas (contato_id, campanha_id) VALUES (?, ?)",
            (contato_id, campanha_id),
        )
        await db.commit()
        return cur.lastrowid


async def marcar_chamada_atendida(contato_id: int, corretor_id: int | None = None):
    """Marca quando o corretor efetivamente atendeu para separar toque e conversa."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE chamadas SET atendida_em = CURRENT_TIMESTAMP, corretor_id = ? "
            "WHERE id = (SELECT id FROM chamadas WHERE contato_id = ? "
            "AND finalizada_em IS NULL ORDER BY id DESC LIMIT 1)",
            (corretor_id, contato_id),
        )
        await db.commit()


async def finalizar_chamada(
    contato_id: int,
    resultado: str,
    status_amd: str | None = None,
    corretor_id: int | None = None,
    causa_erro: str | None = None,
):
    """Fecha a chamada mais recente em aberto (finalizada_em NULL) desse contato."""
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT id, iniciada_em FROM chamadas WHERE contato_id = ? AND finalizada_em IS NULL "
            "ORDER BY id DESC LIMIT 1",
            (contato_id,),
        ) as cur:
            row = await cur.fetchone()
        if not row:
            return
        chamada_id, iniciada_em = row
        duracao = None
        try:
            inicio = datetime.fromisoformat(iniciada_em)
            duracao = max(0, int((datetime.now() - inicio).total_seconds()))
        except Exception:
            pass

        fields = ["resultado = ?", "finalizada_em = CURRENT_TIMESTAMP", "duracao_segundos = ?"]
        values = [resultado, duracao]
        if status_amd is not None:
            fields.append("status_amd = ?")
            values.append(status_amd)
        if corretor_id is not None:
            fields.append("corretor_id = ?")
            values.append(corretor_id)
        if causa_erro is not None:
            fields.append("causa_erro = ?")
            values.append(causa_erro)
        values.append(chamada_id)

        await db.execute(f"UPDATE chamadas SET {', '.join(fields)} WHERE id = ?", values)
        await db.commit()


async def registrar_falha_originacao(contato_id: int, campanha_id: int, causa_erro: str):
    """Registra uma tentativa que falhou antes mesmo de originar (erro ARI/HTTP).

    Sem isso, uma falha aqui nunca virava linha em `chamadas` — ficava só em
    contacts.result, invisível pras métricas de campanha (erros/discadas).
    """
    chamada_id = await criar_chamada(contato_id, campanha_id)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE chamadas SET resultado = 'erro', finalizada_em = CURRENT_TIMESTAMP, "
            "duracao_segundos = 0, causa_erro = ? WHERE id = ?",
            (causa_erro, chamada_id),
        )
        await db.commit()


async def get_metricas_campanha(campanha_id: int) -> dict:
    from recycle import get_recycle_config

    recycle_config = await get_recycle_config()
    async with aiosqlite.connect(DB_PATH) as db:
        interval_min = int(os.getenv("DIAL_INTERVAL_MIN", "45"))
        interval_max = int(os.getenv("DIAL_INTERVAL_MAX", "120"))
        dial_timeout = int(os.getenv("DIAL_TIMEOUT", "30"))
        async with db.execute(
            "SELECT key, value FROM settings WHERE key IN "
            "('DIAL_INTERVAL_MIN', 'DIAL_INTERVAL_MAX', 'DIAL_TIMEOUT')"
        ) as cur:
            for key, value in await cur.fetchall():
                if value:
                    if key == "DIAL_INTERVAL_MIN":
                        interval_min = int(value)
                    elif key == "DIAL_INTERVAL_MAX":
                        interval_max = int(value)
                    elif key == "DIAL_TIMEOUT":
                        dial_timeout = int(value)

        async with db.execute(
            "SELECT COUNT(*) FROM contacts WHERE campaign_id = ?", (campanha_id,)
        ) as cur:
            (total_contatos,) = await cur.fetchone()

        async with db.execute(
            "SELECT COUNT(*) FROM chamadas WHERE campanha_id = ?", (campanha_id,)
        ) as cur:
            (discadas,) = await cur.fetchone()

        async with db.execute(
            "SELECT resultado, COUNT(*) FROM chamadas WHERE campanha_id = ? GROUP BY resultado",
            (campanha_id,),
        ) as cur:
            por_resultado = {r[0] or "em_andamento": r[1] for r in await cur.fetchall()}

        async with db.execute(
            "SELECT status, COUNT(*) FROM contacts WHERE campaign_id = ? GROUP BY status",
            (campanha_id,),
        ) as cur:
            por_status_contato = {r[0]: r[1] for r in await cur.fetchall()}

        async with db.execute(
            "SELECT status_amd, COUNT(*) FROM chamadas WHERE campanha_id = ? "
            "AND status_amd IS NOT NULL AND status_amd != '' GROUP BY status_amd",
            (campanha_id,),
        ) as cur:
            por_amd = {r[0]: r[1] for r in await cur.fetchall()}

        async with db.execute(
            """SELECT
                 AVG(CASE WHEN resultado = 'atendeu' AND atendida_em IS NOT NULL
                     THEN MAX(0, strftime('%s', atendida_em) - strftime('%s', iniciada_em)) END),
                 AVG(CASE WHEN resultado = 'atendeu' AND atendida_em IS NOT NULL AND finalizada_em IS NOT NULL
                     THEN MAX(0, strftime('%s', finalizada_em) - strftime('%s', atendida_em)) END),
                 SUM(CASE WHEN duracao_segundos IS NOT NULL AND duracao_segundos <= 6 THEN 1 ELSE 0 END),
                 COUNT(DISTINCT contato_id),
                 AVG(CASE WHEN finalizada_em IS NOT NULL AND duracao_segundos IS NOT NULL
                     THEN duracao_segundos END)
               FROM chamadas WHERE campanha_id = ?""",
            (campanha_id,),
        ) as cur:
            (
                tempo_ate_atender,
                tempo_conversa,
                chamadas_curtas,
                contatos_discados,
                duracao_media,
            ) = await cur.fetchone()

        async with db.execute(
            "SELECT COALESCE(SUM(tentativas), 0), COALESCE(AVG(tentativas), 0), "
            "SUM(CASE WHEN COALESCE(tentativas,0) >= ? THEN 1 ELSE 0 END) "
            "FROM contacts WHERE campaign_id = ?",
            (recycle_config["max_tentativas"], campanha_id),
        ) as cur:
            total_tentativas_contato, media_tentativas, no_limite = await cur.fetchone()

        # Compara o horário registrado de cada origem com a origem anterior.
        # É somente auditoria: não interfere no pacing nem na telefonia.
        async with db.execute(
            """WITH intervalos AS (
                   SELECT id,
                          strftime('%s', iniciada_em) -
                          LAG(strftime('%s', iniciada_em)) OVER (ORDER BY iniciada_em, id) AS segundos
                     FROM chamadas
                    WHERE campanha_id = ? AND iniciada_em IS NOT NULL
               )
               SELECT COUNT(segundos), AVG(segundos), MIN(segundos), MAX(segundos),
                      SUM(CASE WHEN segundos < ? THEN 1 ELSE 0 END)
                 FROM intervalos
                WHERE segundos IS NOT NULL""",
            (campanha_id, interval_min),
        ) as cur:
            (
                intervalos_medidos,
                intervalo_medio,
                intervalo_menor,
                intervalo_maior,
                intervalos_abaixo_minimo,
            ) = await cur.fetchone()

        async with db.execute(
            """SELECT segundos FROM (
                   SELECT id,
                          strftime('%s', iniciada_em) -
                          LAG(strftime('%s', iniciada_em)) OVER (ORDER BY iniciada_em, id) AS segundos
                     FROM chamadas
                    WHERE campanha_id = ? AND iniciada_em IS NOT NULL
               ) WHERE segundos IS NOT NULL ORDER BY id DESC LIMIT 1""",
            (campanha_id,),
        ) as cur:
            row = await cur.fetchone()
            ultimo_intervalo = row[0] if row else None

        # Auditoria passiva do timeout: mede tentativas encerradas como não
        # atendidas, mas não desliga nem altera qualquer canal telefônico.
        async with db.execute(
            """SELECT COUNT(*), AVG(duracao_segundos), MAX(duracao_segundos),
                      SUM(CASE WHEN duracao_segundos > ? THEN 1 ELSE 0 END)
                 FROM chamadas
                WHERE campanha_id = ?
                  AND resultado = 'nao_atendeu'
                  AND duracao_segundos IS NOT NULL""",
            (dial_timeout, campanha_id),
        ) as cur:
            (
                timeouts_medidos,
                duracao_media_nao_atendida,
                duracao_maxima_nao_atendida,
                chamadas_acima_timeout,
            ) = await cur.fetchone()

    atendidas = por_resultado.get("atendeu", 0)
    sem_agente = por_resultado.get("sem_agente", 0)
    # Humanos detectados pelo AMD (quando o campo está preenchido)
    amd_humano = sum(
        v
        for k, v in por_amd.items()
        if str(k).upper() in ("HUMAN", "HUMANO", "PERSON")
    )
    amd_maquina = sum(
        v
        for k, v in por_amd.items()
        if str(k).upper() in ("MACHINE", "MAQUINA", "MÁQUINA", "NOTSURE", "NOT_SURE")
    )
    # Abandono operacional: lead humano sem corretor / (atendidas + sem agente)
    base_abandono = atendidas + sem_agente
    taxa_abandono = round((sem_agente / base_abandono * 100), 1) if base_abandono else 0.0

    return {
        "total_contatos": total_contatos,
        "discadas": discadas,
        "atendidas": atendidas,
        "caixas_postais": por_resultado.get("caixa_postal", 0),
        "nao_atendidas": por_resultado.get("nao_atendeu", 0),
        "sem_agente": sem_agente,
        "erros": por_resultado.get("erro", 0) + por_resultado.get("error", 0),
        "em_andamento": por_resultado.get("em_andamento", 0),
        "descartados": por_status_contato.get("descartado", 0),
        "pendentes": por_status_contato.get("pending", 0),
        "em_atendimento": por_status_contato.get("em_atendimento", 0),
        "taxa_atendimento": round((atendidas / discadas * 100), 1) if discadas else 0,
        "taxa_abandono": taxa_abandono,
        "retentativas": max(0, discadas - (contatos_discados or 0)),
        "tempo_medio_ate_atender_segundos": round(tempo_ate_atender or 0),
        "tempo_medio_conversa_segundos": round(tempo_conversa or 0),
        "duracao_media_segundos": round(duracao_media or 0),
        "chamadas_curtas": chamadas_curtas or 0,
        "amd_humano": amd_humano,
        "amd_maquina": amd_maquina,
        "amd_outros": max(0, sum(por_amd.values()) - amd_humano - amd_maquina),
        "por_amd": por_amd,
        "media_tentativas_contato": round(media_tentativas or 0, 2),
        "contatos_no_limite_tentativas": no_limite or 0,
        "total_tentativas_contato": total_tentativas_contato or 0,
        "intervalo_configurado_min_segundos": interval_min,
        "intervalo_configurado_max_segundos": interval_max,
        "intervalos_medidos": intervalos_medidos or 0,
        "ultimo_intervalo_real_segundos": ultimo_intervalo,
        "intervalo_medio_real_segundos": round(intervalo_medio or 0),
        "intervalo_menor_real_segundos": intervalo_menor,
        "intervalo_maior_real_segundos": intervalo_maior,
        "intervalos_abaixo_minimo": intervalos_abaixo_minimo or 0,
        "timeout_configurado_segundos": dial_timeout,
        "timeouts_medidos": timeouts_medidos or 0,
        "duracao_media_nao_atendida_segundos": round(duracao_media_nao_atendida or 0),
        "duracao_maxima_nao_atendida_segundos": duracao_maxima_nao_atendida or 0,
        "chamadas_acima_timeout": chamadas_acima_timeout or 0,
    }
