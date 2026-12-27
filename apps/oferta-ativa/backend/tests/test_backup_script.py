from __future__ import annotations

import ast
import datetime as dt
import importlib.util
import json
import sqlite3
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "ofertaativa_backup.py"
SERVICE = Path(__file__).resolve().parents[2] / "systemd" / "ofertaativa-backup.service"
SPEC = importlib.util.spec_from_file_location("ofertaativa_backup", SCRIPT)
assert SPEC and SPEC.loader
backup = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(backup)


def _database(path: Path) -> None:
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("CREATE TABLE parent (id INTEGER PRIMARY KEY, value TEXT)")
        db.execute(
            "CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parent(id))"
        )
        db.execute("INSERT INTO parent VALUES (1, 'preservado')")
        db.execute("INSERT INTO child VALUES (1, 1)")
        db.execute("PRAGMA user_version=1")


def test_online_backup_is_integral_and_verifiable(tmp_path):
    source = tmp_path / "source.db"
    root = tmp_path / "backups"
    _database(source)

    result = backup.create_backup(
        source, root, keep=30, now=dt.datetime(2026, 8, 9, 2, 30)
    )
    verified = backup.verify_backup(result)

    assert verified["quick_check"] == "ok"
    assert verified["foreign_key_violations"] == 0
    assert verified["user_version"] == 1
    with sqlite3.connect(result / "autodialer.db") as db:
        assert db.execute("SELECT value FROM parent WHERE id=1").fetchone()[0] == "preservado"
    metadata = json.loads((result / "metadata.json").read_text(encoding="utf-8"))
    assert metadata["managed_by"] == backup.MANAGED_BY
    assert metadata["result"] == "success"


def test_source_connection_is_query_only(tmp_path):
    source = tmp_path / "source.db"
    _database(source)

    with backup.open_source_database(source) as db:
        assert db.execute("PRAGMA query_only").fetchone()[0] == 1
        with pytest.raises(sqlite3.OperationalError, match="readonly"):
            db.execute("INSERT INTO parent VALUES (2, 'nao deve gravar')")

    with sqlite3.connect(source) as db:
        assert db.execute("SELECT count(*) FROM parent").fetchone()[0] == 1


def test_retention_removes_only_old_managed_successful_backups(tmp_path):
    source = tmp_path / "source.db"
    root = tmp_path / "backups"
    _database(source)
    times = [dt.datetime(2026, 8, day, 2, 30) for day in (1, 2, 3)]
    for moment in times:
        backup.create_backup(source, root, keep=30, now=moment)

    unrelated = root / "manual-important"
    unrelated.mkdir()
    incomplete = root / "ofertaativa-db-20260804-023000"
    incomplete.mkdir()

    removed = backup.prune_managed_backups(root, keep=2)

    assert [path.name for path in removed] == ["ofertaativa-db-20260801-023000"]
    assert unrelated.exists()
    assert incomplete.exists()
    assert (root / "ofertaativa-db-20260803-023000").exists()
    assert (root / "ofertaativa-db-20260802-023000").exists()


def test_verify_rejects_modified_backup(tmp_path):
    source = tmp_path / "source.db"
    root = tmp_path / "backups"
    _database(source)
    result = backup.create_backup(
        source, root, keep=30, now=dt.datetime(2026, 8, 9, 2, 30)
    )
    with (result / "autodialer.db").open("ab") as stream:
        stream.write(b"alterado")

    with pytest.raises(RuntimeError, match="SHA-256"):
        backup.verify_backup(result)


def test_exclusive_lock_rejects_concurrent_execution(tmp_path):
    lock_path = tmp_path / "backup.lock"
    with backup.exclusive_lock(lock_path):
        with pytest.raises(RuntimeError, match="outro backup"):
            with backup.exclusive_lock(lock_path):
                pytest.fail("segundo lock nao deveria ser adquirido")


def test_script_syntax_is_compatible_with_python_39():
    source = SCRIPT.read_text(encoding="utf-8")
    ast.parse(source, filename=str(SCRIPT), feature_version=(3, 9))


def test_systemd_sandbox_allows_only_required_write_paths():
    unit = SERVICE.read_text(encoding="utf-8")
    write_paths = {
        line.split("=", 1)[1]
        for line in unit.splitlines()
        if line.startswith("ReadWritePaths=")
    }
    assert write_paths == {
        "/root/ofertaativa-backups",
        "/run/lock",
        "/root/ofertaativa/contacts",
    }
    assert "PrivateNetwork=true" in unit
    assert "PrivateDevices=true" in unit
    assert "ProtectSystem=strict" in unit
    assert "ProtectKernelTunables=true" in unit
    assert "ProtectKernelModules=true" in unit
    assert "ReadOnlyPaths=/root/ofertaativa/contacts" not in unit
