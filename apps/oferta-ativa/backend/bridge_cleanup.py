"""Limpeza diária e auditada de bridges Stasis vazios.

Este job é independente do fluxo de chamadas. Ele só roda no horário
programado, exige ociosidade total e nunca encerra canais ou bridges ativos.
"""

import asyncio
import os
from datetime import datetime, timedelta, timezone

import aiohttp
import aiosqlite

from app_time import APP_TIMEZONE, APP_ZONE
from models import DB_PATH, read_env_or_file


ASTERISK_HOST = os.getenv("ASTERISK_HOST", "asterisk")
ARI_USER = os.getenv("ASTERISK_ARI_USER", "")
ARI_PASS = read_env_or_file("ASTERISK_ARI_PASS", "")
ARI_BASE = f"http://{ASTERISK_HOST}:8088/ari"

BRIDGE_CLEANUP_HOUR = int(os.getenv("BRIDGE_CLEANUP_HOUR", "3"))
BRIDGE_CLEANUP_MIN_AGE_MINUTES = int(
    os.getenv("BRIDGE_CLEANUP_MIN_AGE_MINUTES", "60")
)
BRIDGE_CLEANUP_TIMEZONE = APP_TIMEZONE


def next_scheduled_run(now: datetime | None = None) -> datetime:
    tz = APP_ZONE
    local_now = now.astimezone(tz) if now else datetime.now(tz)
    result = local_now.replace(
        hour=BRIDGE_CLEANUP_HOUR, minute=0, second=0, microsecond=0
    )
    if result <= local_now:
        result += timedelta(days=1)
    return result


async def _ari_get_json(path: str):
    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{ARI_BASE}{path}",
            auth=aiohttp.BasicAuth(ARI_USER, ARI_PASS),
            timeout=aiohttp.ClientTimeout(total=10),
        ) as response:
            if response.status == 404:
                return None
            response.raise_for_status()
            return await response.json()


async def _ari_delete_bridge(bridge_id: str) -> bool:
    async with aiohttp.ClientSession() as session:
        async with session.delete(
            f"{ARI_BASE}/bridges/{bridge_id}",
            auth=aiohttp.BasicAuth(ARI_USER, ARI_PASS),
            timeout=aiohttp.ClientTimeout(total=10),
        ) as response:
            if response.status == 404:
                return False
            response.raise_for_status()
            return True


async def _system_activity_reasons() -> list[str]:
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            """SELECT
                (SELECT COUNT(*) FROM campaigns WHERE status = 'running'),
                (SELECT COUNT(*) FROM contacts
                    WHERE status IN ('calling', 'em_atendimento')),
                (SELECT COUNT(*) FROM chamadas WHERE finalizada_em IS NULL),
                (SELECT COUNT(*) FROM agentes WHERE status = 'em_chamada')
            """
        ) as cur:
            running, contacts_busy, open_calls, agents_busy = await cur.fetchone()

    reasons = []
    if running:
        reasons.append(f"{running} campanha(s) em execução")
    if contacts_busy:
        reasons.append(f"{contacts_busy} contato(s) em chamada")
    if open_calls:
        reasons.append(f"{open_calls} chamada(s) aberta(s)")
    if agents_busy:
        reasons.append(f"{agents_busy} atendente(s) em chamada")
    return reasons


def _parse_creation_time(value: str) -> datetime | None:
    try:
        parsed = datetime.fromisoformat(value)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def _is_eligible_bridge(bridge: dict, now: datetime) -> bool:
    created_at = _parse_creation_time(bridge.get("creationtime"))
    if not created_at:
        return False
    age = now - created_at.astimezone(timezone.utc)
    return (
        bridge.get("creator") == "Stasis"
        and bridge.get("bridge_class") == "stasis"
        and bridge.get("technology") == "simple_bridge"
        and not bridge.get("channels")
        and age >= timedelta(minutes=BRIDGE_CLEANUP_MIN_AGE_MINUTES)
    )


async def _create_run(started_at: str) -> int:
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO bridge_cleanup_runs (iniciada_em, status) "
            "VALUES (?, 'executando')",
            (started_at,),
        )
        await db.commit()
        return cur.lastrowid


async def _finish_run(run_id: int, result: dict):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """UPDATE bridge_cleanup_runs SET
                finalizada_em = ?, status = ?, bridges_encontrados = ?,
                bridges_vazios = ?, bridges_elegiveis = ?,
                bridges_removidos = ?, motivo = ?
               WHERE id = ?""",
            (
                datetime.now(timezone.utc).isoformat(),
                result["status"],
                result["bridges_encontrados"],
                result["bridges_vazios"],
                result["bridges_elegiveis"],
                result["bridges_removidos"],
                result.get("motivo", ""),
                run_id,
            ),
        )
        await db.commit()


async def run_bridge_cleanup_once(now: datetime | None = None) -> dict:
    """Executa uma limpeza conservadora e sempre devolve um relatório."""
    utc_now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    result = {
        "status": "sucesso",
        "bridges_encontrados": 0,
        "bridges_vazios": 0,
        "bridges_elegiveis": 0,
        "bridges_removidos": 0,
        "motivo": "",
    }
    run_id = await _create_run(utc_now.isoformat())

    try:
        reasons = await _system_activity_reasons()
        channels = await _ari_get_json("/channels")
        if channels:
            reasons.append(f"{len(channels)} canal(is) ativo(s) no Asterisk")
        if reasons:
            result["status"] = "abortado"
            result["motivo"] = "; ".join(reasons)
            await _finish_run(run_id, result)
            return result

        bridges = await _ari_get_json("/bridges") or []
        result["bridges_encontrados"] = len(bridges)
        result["bridges_vazios"] = sum(
            1 for bridge in bridges if not bridge.get("channels")
        )
        eligible = [
            bridge for bridge in bridges if _is_eligible_bridge(bridge, utc_now)
        ]
        result["bridges_elegiveis"] = len(eligible)
        errors = []

        for bridge in eligible:
            # Se a operação começou durante a janela do job, interrompe antes
            # da próxima exclusão. Nunca alcança o bridge novo da chamada.
            late_reasons = await _system_activity_reasons()
            live_channels = await _ari_get_json("/channels")
            if live_channels:
                late_reasons.append(
                    f"{len(live_channels)} canal(is) ativo(s) no Asterisk"
                )
            if late_reasons:
                result["status"] = "abortado"
                result["motivo"] = "; ".join(late_reasons)
                break

            # Revalida o bridge imediatamente antes de cada exclusão.
            detail = await _ari_get_json(f"/bridges/{bridge['id']}")
            if not detail or not _is_eligible_bridge(detail, utc_now):
                continue
            try:
                if await _ari_delete_bridge(bridge["id"]):
                    result["bridges_removidos"] += 1
                    print(f"[bridge-cleanup] removido bridge={bridge['id']}")
            except Exception as exc:
                errors.append(f"{bridge['id']}: {type(exc).__name__}")

        if errors:
            result["status"] = "erro"
            result["motivo"] = "; ".join(errors)
    except asyncio.CancelledError:
        result["status"] = "abortado"
        result["motivo"] = "backend encerrado durante a execução"
        await asyncio.shield(_finish_run(run_id, result))
        raise
    except Exception as exc:
        result["status"] = "erro"
        result["motivo"] = f"{type(exc).__name__}: {exc}"

    await _finish_run(run_id, result)
    print(
        "[bridge-cleanup] "
        f"status={result['status']} encontrados={result['bridges_encontrados']} "
        f"elegiveis={result['bridges_elegiveis']} "
        f"removidos={result['bridges_removidos']} motivo={result['motivo'] or '-'}"
    )
    return result


async def run_bridge_cleanup_loop():
    """Agenda a execução diária sem rodar imediatamente no startup."""
    while True:
        scheduled = next_scheduled_run()
        delay = max(1, (scheduled - datetime.now(scheduled.tzinfo)).total_seconds())
        print(f"[bridge-cleanup] próxima execução={scheduled.isoformat()}")
        await asyncio.sleep(delay)
        await run_bridge_cleanup_once()


async def get_bridge_cleanup_report(limit: int = 7) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM bridge_cleanup_runs ORDER BY id DESC LIMIT ?",
            (max(1, min(limit, 30)),),
        ) as cur:
            runs = [dict(row) for row in await cur.fetchall()]
    return {
        "schedule": {
            "hour": BRIDGE_CLEANUP_HOUR,
            "timezone": BRIDGE_CLEANUP_TIMEZONE,
            "minimum_age_minutes": BRIDGE_CLEANUP_MIN_AGE_MINUTES,
            "next_run_at": next_scheduled_run().isoformat(),
        },
        "runs": runs,
    }
