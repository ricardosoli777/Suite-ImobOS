from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import rtp_monitor


@pytest.mark.parametrize(
    ("previous", "current", "expected"),
    [
        ({"txcount": 100, "rxcount": 100}, {"txcount": 180, "rxcount": 175}, "ok"),
        ({"txcount": 100, "rxcount": 100}, {"txcount": 180, "rxcount": 100}, "no_inbound_rtp"),
        ({"txcount": 100, "rxcount": 100}, {"txcount": 100, "rxcount": 180}, "no_outbound_rtp"),
        ({"txcount": 100, "rxcount": 100}, {"txcount": 100, "rxcount": 100}, "no_rtp"),
        ({"txcount": 100, "rxcount": 100}, {"txcount": 110, "rxcount": 100}, "ok"),
    ],
)
def test_classify_sample(previous, current, expected):
    assert rtp_monitor.classify_sample(previous, current, 50) == expected


@pytest.mark.asyncio
async def test_monitors_are_isolated_and_cancelled(monkeypatch):
    async def wait_forever(*args, **kwargs):
        await asyncio.Event().wait()

    monkeypatch.setattr(rtp_monitor, "RTP_MONITOR_ENABLED", True)
    monkeypatch.setattr(rtp_monitor, "monitor_call", wait_forever)
    rtp_monitor._tasks.clear()
    base = {
        "contact_id": 1,
        "campaign_id": 2,
        "agent_id": 3,
        "agent_channel_id": "agent-a",
        "bridge_id": "bridge-a",
    }
    rtp_monitor.start_call_monitor(None, "http://ari", None, "lead-a", base)
    rtp_monitor.start_call_monitor(
        None, "http://ari", None, "lead-b", {**base, "contact_id": 4, "bridge_id": "bridge-b"}
    )
    await asyncio.sleep(0)
    assert set(rtp_monitor._tasks) == {"lead-a", "lead-b"}
    assert rtp_monitor._tasks["lead-a"] is not rtp_monitor._tasks["lead-b"]

    rtp_monitor.stop_call_monitor("lead-a")
    await asyncio.sleep(0)
    assert "lead-a" not in rtp_monitor._tasks
    assert "lead-b" in rtp_monitor._tasks
    rtp_monitor.stop_call_monitor("lead-b")
    await asyncio.sleep(0)
    assert not rtp_monitor._tasks


@pytest.mark.asyncio
async def test_stop_all_monitors(monkeypatch):
    async def wait_forever(*args, **kwargs):
        await asyncio.Event().wait()

    monkeypatch.setattr(rtp_monitor, "RTP_MONITOR_ENABLED", True)
    monkeypatch.setattr(rtp_monitor, "monitor_call", wait_forever)
    rtp_monitor._tasks.clear()
    call = {
        "contact_id": 1,
        "campaign_id": 2,
        "agent_id": 3,
        "agent_channel_id": "agent",
        "bridge_id": "bridge",
    }
    rtp_monitor.start_call_monitor(None, "http://ari", None, "lead-a", call)
    rtp_monitor.start_call_monitor(None, "http://ari", None, "lead-b", call)
    await asyncio.sleep(0)
    rtp_monitor.stop_all_monitors()
    await asyncio.sleep(0)
    assert not rtp_monitor._tasks
