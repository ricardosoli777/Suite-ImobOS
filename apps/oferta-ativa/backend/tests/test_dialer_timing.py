import asyncio
import time

import aiosqlite
import pytest


def test_wave_waits_for_other_channel_before_refilling():
    import dialer

    draining, observed = dialer._wave_drain_state(False, 10.0, 20.0, 1)
    assert draining is True
    assert observed == 20.0

    # O outro canal ainda está tocando: não libera uma nova origem.
    draining, observed = dialer._wave_drain_state(draining, observed, 20.0, 1)
    assert draining is True

    # A próxima rodada só é liberada quando não resta chamada da anterior.
    draining, observed = dialer._wave_drain_state(draining, observed, 20.0, 0)
    assert draining is False


async def _create_timing_db(path):
    async with aiosqlite.connect(path) as db:
        await db.executescript(
            """
            CREATE TABLE campaigns (
                id INTEGER PRIMARY KEY,
                status TEXT,
                active_elapsed_seconds INTEGER DEFAULT 0,
                active_since TIMESTAMP
            );
            CREATE TABLE contacts (
                id INTEGER PRIMARY KEY,
                campaign_id INTEGER,
                name TEXT,
                phone TEXT,
                status TEXT DEFAULT 'pending',
                called_at TIMESTAMP,
                result TEXT,
                tentativas INTEGER DEFAULT 0,
                proxima_tentativa TIMESTAMP
            );
            CREATE TABLE chamadas (
                id INTEGER PRIMARY KEY,
                contato_id INTEGER,
                campanha_id INTEGER,
                resultado TEXT,
                iniciada_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                finalizada_em TIMESTAMP,
                duracao_segundos INTEGER,
                causa_erro TEXT
            );
            CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE campaign_agents (
                campaign_id INTEGER NOT NULL,
                agent_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (campaign_id, agent_id)
            );
            """
        )
        await db.commit()


@pytest.mark.asyncio
async def test_timeout_hangs_up_only_contact_still_calling(tmp_path, monkeypatch):
    import calls
    import dialer

    db_path = str(tmp_path / "timeout.db")
    await _create_timing_db(db_path)
    monkeypatch.setattr(calls, "DB_PATH", db_path)
    async with aiosqlite.connect(db_path) as db:
        await db.execute("INSERT INTO campaigns (id, status) VALUES (1, 'running')")
        await db.execute(
            "INSERT INTO contacts (id, campaign_id, status) VALUES (10, 1, 'calling')"
        )
        await db.execute(
            "INSERT INTO chamadas (contato_id, campanha_id) VALUES (10, 1)"
        )
        await db.commit()

    hung_up = []
    events = []

    async def fake_sleep(_):
        return None

    async def fake_hangup(channel_id):
        hung_up.append(channel_id)
        return True

    async def fake_broadcast(event):
        events.append(event)

    monkeypatch.setattr(dialer.asyncio, "sleep", fake_sleep)
    monkeypatch.setattr(dialer, "_hangup_operational_channel", fake_hangup)

    await dialer._enforce_call_timeout(
        db_path, 10, 1, "lead-channel-10", 30, fake_broadcast
    )

    async with aiosqlite.connect(db_path) as db:
        status, result = await (
            await db.execute("SELECT status, result FROM contacts WHERE id = 10")
        ).fetchone()
        chamada_result, finalizada = await (
            await db.execute(
                "SELECT resultado, finalizada_em FROM chamadas WHERE contato_id = 10"
            )
        ).fetchone()

    assert (status, result) == ("no_answer", "timeout")
    assert hung_up == ["lead-channel-10"]
    assert events[-1]["result"] == "no_answer"
    assert chamada_result == "nao_atendeu"
    assert finalizada is not None


@pytest.mark.asyncio
async def test_timeout_never_hangs_up_contact_already_answered(tmp_path, monkeypatch):
    import dialer

    db_path = str(tmp_path / "answered.db")
    await _create_timing_db(db_path)
    async with aiosqlite.connect(db_path) as db:
        await db.execute("INSERT INTO campaigns (id, status) VALUES (1, 'running')")
        await db.execute(
            "INSERT INTO contacts (id, campaign_id, status) "
            "VALUES (11, 1, 'em_atendimento')"
        )
        await db.commit()

    async def fake_sleep(_):
        return None

    async def forbidden_hangup(_):
        raise AssertionError("canal atendido não pode ser encerrado pelo timeout")

    async def forbidden_broadcast(_):
        raise AssertionError("chamada atendida não pode virar no_answer")

    monkeypatch.setattr(dialer.asyncio, "sleep", fake_sleep)
    monkeypatch.setattr(dialer, "_hangup_operational_channel", forbidden_hangup)

    await dialer._enforce_call_timeout(
        db_path, 11, 1, "lead-channel-11", 30, forbidden_broadcast
    )

    async with aiosqlite.connect(db_path) as db:
        (status,) = await (
            await db.execute("SELECT status FROM contacts WHERE id = 11")
        ).fetchone()
    assert status == "em_atendimento"


@pytest.mark.asyncio
async def test_campaign_respects_interval_between_each_origin(tmp_path, monkeypatch):
    import agents
    import calls
    import dialer
    import models
    import recycle

    db_path = str(tmp_path / "pacing.db")
    await _create_timing_db(db_path)
    monkeypatch.setattr(models, "DB_PATH", db_path)
    monkeypatch.setattr(calls, "DB_PATH", db_path)
    monkeypatch.setattr(recycle, "DB_PATH", db_path)
    monkeypatch.setattr(agents, "DB_PATH", db_path)
    async with aiosqlite.connect(db_path) as db:
        await db.execute("INSERT INTO campaigns (id, status) VALUES (1, 'running')")
        await db.executemany(
            "INSERT INTO contacts (id, campaign_id, name, phone) VALUES (?, 1, ?, ?)",
            [(1, "A", "11900000001"), (2, "B", "11900000002"), (3, "C", "11900000003")],
        )
        await db.commit()

    originated_at = []

    async def fake_originate(_phone, contact_id, _campaign_id):
        originated_at.append(time.monotonic())
        async with aiosqlite.connect(db_path) as db:
            await db.execute(
                "UPDATE contacts SET status = 'atendeu' WHERE id = ?", (contact_id,)
            )
            await db.commit()
        dialer.notify_campaign_activity(1)
        return f"channel-{contact_id}"

    async def fake_create_call(_contact_id, _campaign_id):
        return 1

    async def fake_active_count():
        return 3

    async def fixed_interval():
        return 0.03

    async def fake_broadcast(_event):
        return None

    monkeypatch.setattr(dialer, "originate_call", fake_originate)
    monkeypatch.setattr(dialer, "random_interval", fixed_interval)
    monkeypatch.setattr(dialer, "_schedule_call_timeout", lambda *args: None)
    monkeypatch.setattr(calls, "criar_chamada", fake_create_call)
    monkeypatch.setattr(agents, "get_agentes_ativos_count", fake_active_count)
    monkeypatch.setattr(recycle, "get_recycle_config", lambda: None)

    async def eligible(db, campaign_id, limit):
        async with db.execute(
            "SELECT * FROM contacts WHERE campaign_id = ? AND status = 'pending' "
            "ORDER BY id LIMIT ?",
            (campaign_id, limit),
        ) as cur:
            return await cur.fetchall()

    monkeypatch.setattr(recycle, "contatos_elegiveis_para_discagem", eligible)

    await asyncio.wait_for(dialer.run_campaign(1, db_path, fake_broadcast), timeout=2)

    assert len(originated_at) == 3
    gaps = [b - a for a, b in zip(originated_at, originated_at[1:])]
    assert all(gap >= 0.025 for gap in gaps)
