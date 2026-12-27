from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import call_reports
import models


@pytest.mark.asyncio
async def test_report_filters_period_and_counts_answered_calls(tmp_path, monkeypatch):
    path = tmp_path / "calls.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))
    await models.init_db()
    with sqlite3.connect(path) as db:
        db.execute("INSERT INTO campaigns (id, name) VALUES (1, 'Campanha A')")
        db.execute("INSERT INTO contacts (id, campaign_id, name, phone) VALUES (1, 1, 'Ana', '11999999999')")
        db.executemany(
            "INSERT INTO chamadas (contato_id, campanha_id, iniciada_em, atendida_em, finalizada_em, resultado) VALUES (1,1,?,?,?,?)",
            [("2026-08-26 13:00:00", "2026-08-26 13:00:05", "2026-08-26 13:01:05", "atendeu"),
             ("2026-08-26 14:00:00", None, "2026-08-26 14:00:30", "no_answer"),
             ("2026-08-25 14:00:00", None, "2026-08-25 14:00:30", "no_answer")],
        )
        db.commit()
    report = await call_reports.get_call_report(str(path), "2026-08-26T09:00", "2026-08-26T12:00")
    assert report == {"feitas": 2, "atendidas": 1, "caixas_postais": 0, "nao_atendidas": 1, "em_andamento": 0,
                      "taxa_atendimento": 50.0, "conversa_media_segundos": 60,
                      "conversa_total_segundos": 60}
    exported = await call_reports.export_call_report_txt(
        str(path), "2026-08-26T09:00", "2026-08-26T12:00"
    )
    assert exported.startswith("\ufeffRELATÓRIO DE LIGAÇÕES")
    assert "Campanha: Todas as campanhas" in exported
    table_lines = exported.splitlines()
    assert any("| Ligações feitas" in line and line.rstrip().endswith("2 |") for line in table_lines)
    assert any("| Não atendidas" in line and line.rstrip().endswith("1 |") for line in table_lines)
    assert ";" not in exported


def test_period_rejects_inverted_or_oversized_range():
    with pytest.raises(ValueError, match="posterior"):
        call_reports.period_to_utc("2026-08-26T12:00", "2026-08-26T11:00")
    with pytest.raises(ValueError, match="366"):
        call_reports.period_to_utc("2025-01-01T00:00", "2026-08-26T00:00")


@pytest.mark.asyncio
async def test_filters_return_campaigns_and_only_attendants(tmp_path, monkeypatch):
    path = tmp_path / "filters.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))
    await models.init_db()
    with sqlite3.connect(path) as db:
        db.execute("INSERT INTO campaigns (id, name) VALUES (1, 'Campanha A')")
        db.execute("INSERT INTO agentes (id, nome, extensao, senha_sip, role, ativo, activation_token_hash) VALUES (1, 'Atendente A', '1001', 'teste-1', 'atendente', 1, 'hash-1')")
        db.execute("INSERT INTO agentes (id, nome, extensao, senha_sip, role, ativo, activation_token_hash) VALUES (2, 'Gerente A', '1002', 'teste-2', 'gerente', 1, 'hash-2')")
        db.execute("INSERT INTO agentes (id, nome, extensao, senha_sip, role, ativo) VALUES (3, 'Histórico', '1003', 'teste-3', 'atendente', 1)")
        db.commit()
    filters = await call_reports.get_call_report_filters(str(path))
    assert filters["campaigns"] == [{"id": 1, "name": "Campanha A"}]
    assert filters["attendants"] == [{"id": 1, "nome": "Atendente A"}]


@pytest.mark.asyncio
async def test_attendant_filter_keeps_all_attempts_and_unanswered(tmp_path, monkeypatch):
    path = tmp_path / "attendant-report.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))
    await models.init_db()
    with sqlite3.connect(path) as db:
        db.executemany(
            "INSERT INTO chamadas (campanha_id, corretor_id, iniciada_em, atendida_em, finalizada_em, resultado) VALUES (1,?,?,?,?,?)",
            [
                (30, "2026-08-26 13:00:00", "2026-08-26 13:00:05", "2026-08-26 13:01:05", "atendeu"),
                (31, "2026-08-26 14:00:00", "2026-08-26 14:00:05", "2026-08-26 14:01:35", "atendeu"),
                (None, "2026-08-26 15:00:00", None, "2026-08-26 15:00:30", "no_answer"),
            ],
        )
        db.commit()
    report = await call_reports.get_call_report(
        str(path), "2026-08-26T09:00", "2026-08-26T13:00", campaign_id=1, agent_id=30
    )
    assert report["feitas"] == 3
    assert report["atendidas"] == 1
    assert report["nao_atendidas"] == 1
    assert report["conversa_total_segundos"] == 60


@pytest.mark.asyncio
async def test_voicemail_is_separate_from_answered_calls(tmp_path, monkeypatch):
    path = tmp_path / "voicemail-report.db"
    monkeypatch.setattr(models, "DB_PATH", str(path))
    await models.init_db()
    with sqlite3.connect(path) as db:
        db.executemany(
            "INSERT INTO chamadas (campanha_id, corretor_id, iniciada_em, atendida_em, "
            "finalizada_em, resultado) VALUES (1,7,?,?,?,?)",
            [
                ("2026-08-26 13:00:00", "2026-08-26 13:00:05", "2026-08-26 13:01:05", "atendeu"),
                ("2026-08-26 14:00:00", "2026-08-26 14:00:05", "2026-08-26 14:00:20", "caixa_postal"),
            ],
        )
        db.commit()
    report = await call_reports.get_call_report(
        str(path), "2026-08-26T09:00", "2026-08-26T12:00", agent_id=7
    )
    assert report["feitas"] == 2
    assert report["atendidas"] == 1
    assert report["caixas_postais"] == 1
    assert report["conversa_total_segundos"] == 60
