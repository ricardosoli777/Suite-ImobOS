#!/usr/bin/env python3
"""Backup consistente e verificável do banco SQLite do Oferta Ativa."""

from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import sqlite3
import sys
from pathlib import Path
from typing import Iterator, Optional, TextIO

MANAGED_BY = "ofertaativa-backup-v1"
BACKUP_NAME = re.compile(r"^ofertaativa-db-\d{8}-\d{6}$")
DEFAULT_DB_PATH = Path("/root/ofertaativa/contacts/autodialer.db")
DEFAULT_BACKUP_ROOT = Path("/root/ofertaativa-backups")
DEFAULT_LOCK_FILE = Path("/run/lock/ofertaativa-backup.lock")


@contextlib.contextmanager
def exclusive_lock(path: Path) -> Iterator[TextIO]:
    """Impede backup/retencao concorrentes sem deixar lock obsoleto apos crash."""
    path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
    stream = path.open("a+b")
    locked = False
    try:
        if os.name == "nt":
            import msvcrt

            if path.stat().st_size == 0:
                stream.write(b"0")
                stream.flush()
            stream.seek(0)
            try:
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                raise RuntimeError("outro backup do Oferta Ativa esta em andamento") from exc
            locked = True
        else:
            import fcntl

            try:
                fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("outro backup do Oferta Ativa esta em andamento") from exc
            locked = True
        yield stream
    finally:
        if not stream.closed:
            if locked and os.name == "nt":
                import msvcrt

                stream.seek(0)
                try:
                    msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
                except OSError:
                    pass
            elif locked:
                import fcntl

                fcntl.flock(stream.fileno(), fcntl.LOCK_UN)
            stream.close()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def open_source_database(path: Path) -> sqlite3.Connection:
    """Abre a origem sem permitir comandos SQL que alterem o banco ativo."""
    connection = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    connection.execute("PRAGMA query_only=ON")
    return connection


def inspect_database(path: Path) -> dict[str, object]:
    connection = open_source_database(path)
    try:
        quick_check = connection.execute("PRAGMA quick_check").fetchone()[0]
        foreign_key_check = connection.execute("PRAGMA foreign_key_check").fetchall()
        user_version = int(connection.execute("PRAGMA user_version").fetchone()[0])
        table_count = int(
            connection.execute(
                "SELECT count(*) FROM sqlite_master WHERE type='table' "
                "AND name NOT LIKE 'sqlite_%'"
            ).fetchone()[0]
        )
    finally:
        connection.close()
    if quick_check != "ok":
        raise RuntimeError(f"quick_check falhou: {quick_check}")
    if foreign_key_check:
        raise RuntimeError(f"foreign_key_check encontrou {len(foreign_key_check)} violação(ões)")
    return {
        "quick_check": quick_check,
        "foreign_key_violations": 0,
        "user_version": user_version,
        "table_count": table_count,
    }


def online_backup(source_path: Path, destination_path: Path) -> None:
    source = open_source_database(source_path)
    destination = sqlite3.connect(destination_path)
    try:
        source.backup(destination)
    finally:
        destination.close()
        source.close()


def _write_json_exclusive(path: Path, data: dict[str, object]) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        json.dump(data, stream, ensure_ascii=True, indent=2, sort_keys=True)
        stream.write("\n")


def _managed_successful_directories(root: Path) -> list[Path]:
    managed: list[Path] = []
    for candidate in root.iterdir():
        if candidate.is_symlink() or not candidate.is_dir() or not BACKUP_NAME.fullmatch(candidate.name):
            continue
        metadata_path = candidate / "metadata.json"
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if metadata.get("managed_by") == MANAGED_BY and metadata.get("result") == "success":
            managed.append(candidate)
    return sorted(managed, key=lambda path: path.name, reverse=True)


def prune_managed_backups(root: Path, keep: int) -> list[Path]:
    if keep < 1:
        raise ValueError("keep deve ser pelo menos 1")
    root = root.resolve(strict=True)
    removed: list[Path] = []
    for candidate in _managed_successful_directories(root)[keep:]:
        resolved = candidate.resolve(strict=True)
        if resolved.parent != root or resolved == root:
            raise RuntimeError(f"caminho de retenção recusado: {resolved}")
        shutil.rmtree(resolved)
        removed.append(resolved)
    return removed


def create_backup(
    source_path: Path,
    backup_root: Path,
    keep: int,
    now: Optional[dt.datetime] = None,
) -> Path:
    source_path = source_path.resolve(strict=True)
    if not source_path.is_file():
        raise RuntimeError(f"banco não é arquivo: {source_path}")
    backup_root.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(backup_root, 0o700)
    backup_root = backup_root.resolve(strict=True)

    timestamp = (now or dt.datetime.now(dt.timezone.utc)).astimezone().strftime("%Y%m%d-%H%M%S")
    backup_dir = backup_root / f"ofertaativa-db-{timestamp}"
    backup_dir.mkdir(mode=0o700)
    database_path = backup_dir / "autodialer.db"
    metadata_path = backup_dir / "metadata.json"

    online_backup(source_path, database_path)
    os.chmod(database_path, 0o600)
    inspection = inspect_database(database_path)
    digest = sha256_file(database_path)
    metadata: dict[str, object] = {
        "managed_by": MANAGED_BY,
        "result": "success",
        "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "database_file": database_path.name,
        "size_bytes": database_path.stat().st_size,
        "sha256": digest,
        **inspection,
    }
    _write_json_exclusive(metadata_path, metadata)
    (backup_dir / "autodialer.db.sha256").write_text(
        f"{digest}  autodialer.db\n", encoding="ascii"
    )
    os.chmod(backup_dir / "autodialer.db.sha256", 0o600)
    prune_managed_backups(backup_root, keep)
    return backup_dir


def verify_backup(backup_dir: Path) -> dict[str, object]:
    backup_dir = backup_dir.resolve(strict=True)
    metadata = json.loads((backup_dir / "metadata.json").read_text(encoding="utf-8"))
    if metadata.get("managed_by") != MANAGED_BY or metadata.get("result") != "success":
        raise RuntimeError("backup não possui metadado gerenciado válido")
    database_path = backup_dir / "autodialer.db"
    actual_hash = sha256_file(database_path)
    if actual_hash != metadata.get("sha256"):
        raise RuntimeError("SHA-256 do backup diverge do metadado")
    inspection = inspect_database(database_path)
    if inspection["user_version"] != metadata.get("user_version"):
        raise RuntimeError("versão SQLite diverge do metadado")
    return {"sha256": actual_hash, **inspection}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("backup", "verify"))
    parser.add_argument("--db-path", type=Path, default=DEFAULT_DB_PATH)
    parser.add_argument("--backup-root", type=Path, default=DEFAULT_BACKUP_ROOT)
    parser.add_argument("--backup-dir", type=Path)
    parser.add_argument("--keep", type=int, default=30)
    parser.add_argument("--lock-file", type=Path, default=DEFAULT_LOCK_FILE)
    parser.add_argument("--execute", action="store_true")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.action == "backup":
        if not args.execute:
            raise SystemExit("backup exige --execute")
        with exclusive_lock(args.lock_file):
            backup_dir = create_backup(args.db_path, args.backup_root, args.keep)
        print(f"backup={backup_dir}")
        print("status=success")
        return 0
    if not args.backup_dir:
        raise SystemExit("verify exige --backup-dir")
    result = verify_backup(args.backup_dir)
    print(json.dumps(result, ensure_ascii=True, sort_keys=True))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"status=failed error={type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)
