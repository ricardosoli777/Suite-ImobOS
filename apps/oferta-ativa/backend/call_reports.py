"""Consultas somente de leitura para relatórios de chamadas."""

from __future__ import annotations

from datetime import datetime, timezone

import aiosqlite

from app_time import APP_ZONE


def period_to_utc(start: str, end: str) -> tuple[str, str]:
    try:
        start_local = datetime.fromisoformat(start)
        end_local = datetime.fromisoformat(end)
    except (TypeError, ValueError) as exc:
        raise ValueError("Período inválido") from exc
    if start_local.tzinfo is None:
        start_local = start_local.replace(tzinfo=APP_ZONE)
    if end_local.tzinfo is None:
        end_local = end_local.replace(tzinfo=APP_ZONE)
    start_utc = start_local.astimezone(timezone.utc).replace(tzinfo=None)
    end_utc = end_local.astimezone(timezone.utc).replace(tzinfo=None)
    if end_utc <= start_utc:
        raise ValueError("A data final deve ser posterior à data inicial")
    if (end_utc - start_utc).days > 366:
        raise ValueError("O período máximo do relatório é de 366 dias")
    return start_utc.isoformat(sep=" ", timespec="seconds"), end_utc.isoformat(sep=" ", timespec="seconds")


def _filters(start_utc: str, end_utc: str, campaign_id: int | None):
    clauses = ["ch.iniciada_em >= ?", "ch.iniciada_em < ?"]
    params: list[object] = [start_utc, end_utc]
    if campaign_id is not None:
        clauses.append("ch.campanha_id = ?")
        params.append(campaign_id)
    return " AND ".join(clauses), params


async def get_call_report(db_path: str, start: str, end: str, campaign_id: int | None = None,
                          agent_id: int | None = None) -> dict:
    start_utc, end_utc = period_to_utc(start, end)
    where, where_params = _filters(start_utc, end_utc, campaign_id)
    agent_clause = " AND ch.corretor_id = ?" if agent_id is not None else ""
    select_params: list[object] = []
    if agent_id is not None:
        # No discador preditivo, tentativas não atendidas não têm corretor_id.
        # O atendente restringe conversas, mas não pode apagar tentativas do total.
        select_params.extend([agent_id, agent_id, agent_id, agent_id])
    async with aiosqlite.connect(db_path) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            f"""SELECT COUNT(*) AS feitas,
                       SUM(CASE WHEN ch.resultado = 'atendeu' AND ch.atendida_em IS NOT NULL{agent_clause} THEN 1 ELSE 0 END) AS atendidas,
                       SUM(CASE WHEN ch.resultado = 'caixa_postal'{agent_clause} THEN 1 ELSE 0 END) AS caixas_postais,
                       SUM(CASE WHEN ch.finalizada_em IS NOT NULL AND ch.atendida_em IS NULL THEN 1 ELSE 0 END) AS nao_atendidas,
                       SUM(CASE WHEN ch.atendida_em IS NULL AND ch.finalizada_em IS NULL THEN 1 ELSE 0 END) AS em_andamento,
                       AVG(CASE WHEN ch.resultado = 'atendeu' AND ch.atendida_em IS NOT NULL AND ch.finalizada_em IS NOT NULL{agent_clause}
                           THEN MAX(0, strftime('%s', ch.finalizada_em) - strftime('%s', ch.atendida_em)) END) AS conversa_media,
                       SUM(CASE WHEN ch.resultado = 'atendeu' AND ch.atendida_em IS NOT NULL AND ch.finalizada_em IS NOT NULL{agent_clause}
                           THEN MAX(0, strftime('%s', ch.finalizada_em) - strftime('%s', ch.atendida_em)) ELSE 0 END) AS conversa_total
                FROM chamadas ch WHERE {where}""",
            [*select_params, *where_params],
        ) as cursor:
            row = await cursor.fetchone()
    feitas = int(row["feitas"] or 0)
    atendidas = int(row["atendidas"] or 0)
    return {"feitas": feitas, "atendidas": atendidas,
            "caixas_postais": int(row["caixas_postais"] or 0),
            "nao_atendidas": int(row["nao_atendidas"] or 0),
            "em_andamento": int(row["em_andamento"] or 0),
            "taxa_atendimento": round(atendidas * 100 / feitas, 1) if feitas else 0,
            "conversa_media_segundos": round(float(row["conversa_media"] or 0)),
            "conversa_total_segundos": int(row["conversa_total"] or 0)}


async def get_call_report_filters(db_path: str) -> dict:
    """Opções usadas pelos filtros, sem expor campos sensíveis de atendentes."""
    async with aiosqlite.connect(db_path) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT id, name FROM campaigns ORDER BY created_at DESC, id DESC"
        ) as cursor:
            campaigns = [dict(row) for row in await cursor.fetchall()]
        async with db.execute(
            "SELECT id, nome FROM agentes "
            "WHERE COALESCE(role, 'atendente') = 'atendente' "
            "AND ativo = 1 AND activation_token_hash IS NOT NULL "
            "ORDER BY id LIMIT 10"
        ) as cursor:
            attendants = [dict(row) for row in await cursor.fetchall()]
    return {"campaigns": campaigns, "attendants": attendants}


async def export_call_report_txt(db_path: str, start: str, end: str,
                                 campaign_id: int | None = None, agent_id: int | None = None) -> str:
    totals = await get_call_report(db_path, start, end, campaign_id, agent_id)
    campaign_name = "Todas as campanhas"
    attendant_name = "Todos os atendentes"
    async with aiosqlite.connect(db_path) as db:
        if campaign_id is not None:
            row = await (await db.execute("SELECT name FROM campaigns WHERE id = ?", (campaign_id,))).fetchone()
            campaign_name = row[0] if row else f"Campanha #{campaign_id}"
        if agent_id is not None:
            row = await (await db.execute("SELECT nome FROM agentes WHERE id = ?", (agent_id,))).fetchone()
            attendant_name = row[0] if row else f"Atendente #{agent_id}"

    rows = [
        ("Ligações feitas", str(totals["feitas"])),
        ("Atendidas", str(totals["atendidas"])),
        ("Caixas postais", str(totals["caixas_postais"])),
        ("Não atendidas", str(totals["nao_atendidas"])),
        ("Em andamento", str(totals["em_andamento"])),
        ("Taxa de atendimento", f'{totals["taxa_atendimento"]}%'),
        ("Conversa média", f'{totals["conversa_media_segundos"]} segundos'),
        ("Tempo total de conversa", f'{totals["conversa_total_segundos"]} segundos'),
    ]
    indicator_width = max(len("INDICADOR"), *(len(label) for label, _ in rows))
    value_width = max(len("TOTAL"), *(len(value) for _, value in rows))
    border = f"+-{'-' * indicator_width}-+-{'-' * value_width}-+"
    table = [border, f"| {'INDICADOR':<{indicator_width}} | {'TOTAL':>{value_width}} |", border]
    table.extend(f"| {label:<{indicator_width}} | {value:>{value_width}} |" for label, value in rows)
    table.append(border)
    return "\ufeff" + "\r\n".join([
        "RELATÓRIO DE LIGAÇÕES", "", f"Período: {start} até {end}",
        f"Campanha: {campaign_name}", f"Atendente: {attendant_name}", "", *table, "",
    ])
