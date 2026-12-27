"""Testes da proteção da conexão ARI, sem Asterisk ou rede."""

from __future__ import annotations

import asyncio
import importlib
import sqlite3
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import router


def test_agent_call_identity_is_scoped_and_cleared_by_contact():
    router._agent_call_identity.clear()
    router._agent_call_identity[30] = {
        "contact_id": 1956,
        "campaign_id": 57,
        "name": "Ricardo Soares",
        "phone": "11947576690",
    }

    identity = router.get_agent_call_identity(30)
    assert identity["name"] == "Ricardo Soares"

    # Uma finalização antiga não pode apagar a identidade de uma chamada nova.
    router._clear_agent_call_identity(30, 999)
    assert router.get_agent_call_identity(30) is not None

    router._clear_agent_call_identity(30, 1956)
    assert router.get_agent_call_identity(30) is None


@pytest.mark.asyncio
async def test_mark_current_call_voicemail_is_scoped_to_active_agent(tmp_path, monkeypatch):
    path = tmp_path / "voicemail.db"
    # Os smoke tests recarregam `models`; obtenha a instância atualmente usada
    # pelo import dinâmico de router para este teste ser independente da ordem.
    current_models = importlib.import_module("models")
    monkeypatch.setattr(current_models, "DB_PATH", str(path))
    await current_models.init_db()
    with sqlite3.connect(path) as db:
        db.execute("INSERT INTO campaigns (id, name) VALUES (3, 'Campanha')")
        db.execute("INSERT INTO contacts (id, campaign_id, name, phone) VALUES (5, 3, 'Lead', '5511999999999')")
        db.execute("INSERT INTO agentes (id, nome, extensao, senha_sip) VALUES (7, 'Agente', 'agent7', 'x')")
        db.execute(
            "INSERT INTO chamadas (contato_id, campanha_id, corretor_id, atendida_em) "
            "VALUES (5, 3, 7, CURRENT_TIMESTAMP)"
        )
        db.commit()
    router._active_calls.clear()
    router._active_calls["lead-channel"] = {
        "contact_id": 5, "campaign_id": 3, "agent_id": 7,
        "agent_channel_id": "agent-channel", "bridge_id": "bridge",
    }

    assert await router.mark_current_call_voicemail(8) is None
    result = await router.mark_current_call_voicemail(7)
    assert result == {"contact_id": 5, "campaign_id": 3, "result": "caixa_postal"}
    with sqlite3.connect(path) as db:
        row = db.execute(
            "SELECT disposicao_manual, disposicao_em, finalizada_em FROM chamadas"
        ).fetchone()
    assert row[0] == "caixa_postal"
    assert row[1] is not None
    assert row[2] is None
    router._active_calls.clear()


class _FakeWebSocket:
    close_code = 1000

    def __aiter__(self):
        return self

    async def __anext__(self):
        raise StopAsyncIteration

    def exception(self):
        return None


class _WebSocketContext:
    def __init__(self, websocket=None, error=None):
        self.websocket = websocket
        self.error = error

    async def __aenter__(self):
        if self.error:
            raise self.error
        return self.websocket

    async def __aexit__(self, *_):
        return False


class _FakeSession:
    def __init__(self, websocket_context, captured):
        self.websocket_context = websocket_context
        self.captured = captured

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    def ws_connect(self, url, **kwargs):
        self.captured.append((url, kwargs))
        return self.websocket_context


class _DeleteContext:
    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False


class _CleanupSession:
    def __init__(self):
        self.deleted = []

    def delete(self, url, **_):
        self.deleted.append(url)
        return _DeleteContext()


@pytest.mark.asyncio
async def test_cleanup_bridge_attempt_removes_orphan_agent_and_bridge():
    session = _CleanupSession()

    await router._cleanup_bridge_attempt(session, "agent-channel-1", "bridge-1")

    assert session.deleted == [
        f"{router.ARI_BASE}/channels/agent-channel-1",
        f"{router.ARI_BASE}/bridges/bridge-1",
    ]


@pytest.mark.asyncio
async def test_run_router_waits_after_normal_websocket_close(monkeypatch):
    """Fechamento sem exceção não pode provocar reconexão em loop apertado."""
    captured = []
    delays = []
    context = _WebSocketContext(websocket=_FakeWebSocket())

    monkeypatch.setattr(
        router.aiohttp,
        "ClientSession",
        lambda **_: _FakeSession(context, captured),
    )

    async def stop_after_first_delay(delay):
        delays.append(delay)
        raise asyncio.CancelledError

    monkeypatch.setattr(router.asyncio, "sleep", stop_after_first_delay)

    with pytest.raises(asyncio.CancelledError):
        await router.run_router(lambda _: None)

    assert delays == [router.ARI_RECONNECT_DELAY]
    assert len(captured) == 1
    _, options = captured[0]
    assert options["heartbeat"] == router.ARI_WS_HEARTBEAT
    assert options["autoping"] is True


@pytest.mark.asyncio
async def test_run_router_waits_after_connection_error(monkeypatch):
    captured = []
    delays = []
    context = _WebSocketContext(error=ConnectionResetError("ARI indisponível"))

    monkeypatch.setattr(
        router.aiohttp,
        "ClientSession",
        lambda **_: _FakeSession(context, captured),
    )

    async def stop_after_first_delay(delay):
        delays.append(delay)
        raise asyncio.CancelledError

    monkeypatch.setattr(router.asyncio, "sleep", stop_after_first_delay)

    with pytest.raises(asyncio.CancelledError):
        await router.run_router(lambda _: None)

    assert delays == [router.ARI_RECONNECT_DELAY]
    assert len(captured) == 1


@pytest.mark.asyncio
async def test_supervisor_restarts_task_that_finishes(monkeypatch):
    import main

    starts = []
    delays = []

    async def short_lived_task():
        starts.append("started")

    async def stop_supervisor(delay):
        delays.append(delay)
        raise asyncio.CancelledError

    monkeypatch.setattr(main.asyncio, "sleep", stop_supervisor)

    with pytest.raises(asyncio.CancelledError):
        await main._supervise_background_task(
            "test-router",
            short_lived_task,
            restart_delay=3,
        )

    assert starts == ["started"]
    assert delays == [3]
