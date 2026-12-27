"""Coleta não invasiva de estatísticas RTP para chamadas controladas pelo ARI."""

from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime, timezone

import aiohttp


def _env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


RTP_MONITOR_ENABLED = _env_bool("RTP_MONITOR_ENABLED", False)
RTP_MONITOR_INTERVAL = max(5, int(os.getenv("RTP_MONITOR_INTERVAL", "10")))
RTP_MONITOR_TIMEOUT = max(1, min(5, int(os.getenv("RTP_MONITOR_TIMEOUT", "2"))))
RTP_MONITOR_MIN_PACKETS = max(1, int(os.getenv("RTP_MONITOR_MIN_PACKETS", "50")))

_tasks: dict[str, asyncio.Task] = {}


def _log(payload: dict) -> None:
    safe = {"event": "rtp_quality", "timestamp": datetime.now(timezone.utc).isoformat(), **payload}
    print(f"[rtp-monitor] {json.dumps(safe, separators=(',', ':'), sort_keys=True)}", flush=True)


def _counts(stats: dict) -> tuple[int, int]:
    return int(stats.get("txcount") or 0), int(stats.get("rxcount") or 0)


def classify_sample(previous: dict, current: dict, minimum_packets: int) -> str:
    """Classifica crescimento dos contadores sem inspecionar ou gravar áudio."""
    previous_tx, previous_rx = _counts(previous)
    current_tx, current_rx = _counts(current)
    tx_delta = max(0, current_tx - previous_tx)
    rx_delta = max(0, current_rx - previous_rx)
    if tx_delta >= minimum_packets and rx_delta == 0:
        return "no_inbound_rtp"
    if rx_delta >= minimum_packets and tx_delta == 0:
        return "no_outbound_rtp"
    if tx_delta == 0 and rx_delta == 0:
        return "no_rtp"
    return "ok"


async def _get_stats(session: aiohttp.ClientSession, ari_base: str, auth, channel_id: str) -> dict | None:
    try:
        async with session.get(
            f"{ari_base}/channels/{channel_id}/rtp_statistics",
            auth=auth,
            timeout=aiohttp.ClientTimeout(total=RTP_MONITOR_TIMEOUT),
        ) as response:
            if response.status == 404:
                return None
            if response.status >= 300:
                _log({"status": "unavailable", "channel_id": channel_id, "http_status": response.status})
                return None
            data = await response.json()
            return data if isinstance(data, dict) else None
    except (aiohttp.ClientError, asyncio.TimeoutError) as exc:
        _log({"status": "unavailable", "channel_id": channel_id, "reason": type(exc).__name__})
        return None


async def monitor_call(
    session: aiohttp.ClientSession,
    ari_base: str,
    auth,
    call: dict,
    interval: int | None = None,
) -> None:
    delay = interval or RTP_MONITOR_INTERVAL
    channels = {
        "lead": call["lead_channel_id"],
        "agent": call["agent_channel_id"],
    }
    previous: dict[str, dict] = {}
    while True:
        await asyncio.sleep(delay)
        for leg, channel_id in channels.items():
            stats = await _get_stats(session, ari_base, auth, channel_id)
            if stats is None:
                continue
            status = "baseline"
            if leg in previous:
                status = classify_sample(previous[leg], stats, RTP_MONITOR_MIN_PACKETS)
            previous[leg] = stats
            txcount, rxcount = _counts(stats)
            _log({
                "status": status,
                "leg": leg,
                "contact_id": call["contact_id"],
                "campaign_id": call["campaign_id"],
                "agent_id": call["agent_id"],
                "channel_id": channel_id,
                "bridge_id": call["bridge_id"],
                "txcount": txcount,
                "rxcount": rxcount,
                "txjitter": stats.get("txjitter"),
                "rxjitter": stats.get("rxjitter"),
                "rtt": stats.get("rtt"),
                "txploss": stats.get("txploss"),
                "rxploss": stats.get("rxploss"),
            })


def start_call_monitor(session, ari_base: str, auth, lead_channel_id: str, call: dict) -> None:
    if not RTP_MONITOR_ENABLED or lead_channel_id in _tasks:
        return
    monitored_call = {**call, "lead_channel_id": lead_channel_id}
    task = asyncio.create_task(monitor_call(session, ari_base, auth, monitored_call))
    _tasks[lead_channel_id] = task

    def discard(completed: asyncio.Task) -> None:
        if _tasks.get(lead_channel_id) is completed:
            _tasks.pop(lead_channel_id, None)

    task.add_done_callback(discard)


def stop_call_monitor(lead_channel_id: str | None) -> None:
    if not lead_channel_id:
        return
    task = _tasks.pop(lead_channel_id, None)
    if task and not task.done():
        task.cancel()


def stop_all_monitors() -> None:
    for lead_channel_id in list(_tasks):
        stop_call_monitor(lead_channel_id)
