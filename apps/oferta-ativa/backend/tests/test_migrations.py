from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import models
from migrations import SCHEMA_VERSION


def _version(path: Path) -> int:
    with sqlite3.connect(path) as db:
        return int(db.execute("PRAGMA user_version").fetchone()[0])


def _columns(path: Path, table: str) -> set[str]:
    with sqlite3.connect(path) as db:
        return {str(row[1]) for row in db.execute(f'PRAGMA table_info("{table}")')}


@pytest.mark.asyncio
async def test_empty_database_reaches_current_schema(tmp_path, monkeypatch):
    path = tmp_path / "empty.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))

    await models.init_db()

    assert _version(path) == SCHEMA_VERSION
    assert {"causa_erro", "disposicao_manual", "disposicao_em"} <= _columns(path, "chamadas")
    with sqlite3.connect(path) as db:
        indexes = {row[1] for row in db.execute("PRAGMA index_list('chamadas')")}
        assert "idx_chamadas_iniciada_em" in indexes
        assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok"
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []


@pytest.mark.asyncio
async def test_legacy_version_zero_is_upgraded_without_losing_data(tmp_path, monkeypatch):
    path = tmp_path / "legacy.db"
    with sqlite3.connect(path) as db:
        db.executescript(
            """
            CREATE TABLE campaigns (id INTEGER PRIMARY KEY, name TEXT, status TEXT);
            CREATE TABLE contacts (
                id INTEGER PRIMARY KEY, campaign_id INTEGER, name TEXT, phone TEXT,
                status TEXT, called_at TIMESTAMP, result TEXT
            );
            CREATE TABLE whatsapp_contacts (
                id INTEGER PRIMARY KEY, name TEXT, phone TEXT, template_used TEXT,
                note TEXT, sent_at TIMESTAMP, status TEXT
            );
            CREATE TABLE whatsapp_templates (
                id INTEGER PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE agentes (
                id INTEGER PRIMARY KEY, nome TEXT, extensao TEXT, senha_sip TEXT,
                status TEXT, ativo INTEGER, ultimo_heartbeat TIMESTAMP, created_at TIMESTAMP
            );
            CREATE TABLE admins (
                id INTEGER PRIMARY KEY, nome TEXT, email TEXT, senha_hash TEXT,
                senha_salt TEXT, created_at TIMESTAMP
            );
            CREATE TABLE chamadas (
                id INTEGER PRIMARY KEY, contato_id INTEGER, campanha_id INTEGER,
                corretor_id INTEGER, status_amd TEXT, resultado TEXT,
                iniciada_em TIMESTAMP, finalizada_em TIMESTAMP, duracao_segundos INTEGER
            );
            CREATE TABLE sessions (
                token TEXT PRIMARY KEY, tipo TEXT, agent_id INTEGER, created_at TIMESTAMP
            );
            CREATE TABLE bridge_cleanup_runs (
                id INTEGER PRIMARY KEY, iniciada_em TEXT, finalizada_em TEXT,
                status TEXT, bridges_encontrados INTEGER, bridges_vazios INTEGER,
                bridges_elegiveis INTEGER, bridges_removidos INTEGER, motivo TEXT
            );
            INSERT INTO campaigns (id, name, status) VALUES (7, 'Legada', 'paused');
            INSERT INTO contacts (id, campaign_id, name, phone, status)
            VALUES (9, 7, 'Contato', '5511999999999', 'pending');
            PRAGMA user_version=0;
            """
        )
    monkeypatch.setattr(models, "DB_PATH", str(path))

    await models.init_db()

    assert _version(path) == SCHEMA_VERSION
    assert {"tentativas", "proxima_tentativa"} <= _columns(path, "contacts")
    assert {"atendida_em", "causa_erro", "disposicao_manual", "disposicao_em"} <= _columns(path, "chamadas")
    assert {"started_at", "active_elapsed_seconds", "active_since"} <= _columns(
        path, "campaigns"
    )
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM campaigns WHERE id=7").fetchone()[0] == "Legada"
        assert db.execute("SELECT phone FROM contacts WHERE id=9").fetchone()[0] == "5511999999999"
        assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok"


@pytest.mark.asyncio
async def test_repeated_initialization_is_idempotent(tmp_path, monkeypatch):
    path = tmp_path / "repeat.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))
    await models.init_db()

    with sqlite3.connect(path) as db:
        before_schema = db.execute(
            "SELECT type, name, sql FROM sqlite_master "
            "WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"
        ).fetchall()
        before_settings = db.execute("SELECT key, value FROM settings ORDER BY key").fetchall()

    await models.init_db()

    with sqlite3.connect(path) as db:
        after_schema = db.execute(
            "SELECT type, name, sql FROM sqlite_master "
            "WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"
        ).fetchall()
        after_settings = db.execute("SELECT key, value FROM settings ORDER BY key").fetchall()
    assert _version(path) == SCHEMA_VERSION
    assert after_schema == before_schema
    assert after_settings == before_settings
