#!/usr/bin/env python3
"""Replica backups gerenciados do Oferta Ativa para armazenamento externo."""

from __future__ import annotations

import argparse
import json
import os
import stat
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, TextIO

DEFAULT_SOURCE = Path("/root/ofertaativa-backups")
DEFAULT_CONFIG = Path("/etc/ofertaativa/rclone.conf")
DEFAULT_LOCK = Path("/run/lock/ofertaativa-external-backup.lock")
DEFAULT_REMOTE = "ofertaativa-r2:ofertaativa/ofertaativa-backups"


@contextmanager
def exclusive_lock(path: Path) -> Iterator[TextIO]:
    path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
    stream = path.open("a+")
    locked = False
    try:
        if os.name == "nt":
            import msvcrt

            stream.write("0")
            stream.flush()
            stream.seek(0)
            try:
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                raise RuntimeError("outro backup externo do Oferta Ativa esta em andamento") from exc
        else:
            import fcntl

            try:
                fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("outro backup externo do Oferta Ativa esta em andamento") from exc
        locked = True
        yield stream
    finally:
        if locked and os.name == "nt":
            import msvcrt

            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
        elif locked:
            import fcntl

            fcntl.flock(stream.fileno(), fcntl.LOCK_UN)
        stream.close()


def validate_inputs(source: Path, config: Path) -> tuple[Path, Path]:
    source = source.resolve(strict=True)
    config = config.resolve(strict=True)
    if not source.is_dir():
        raise RuntimeError("origem de backup externo nao e diretorio")
    managed = []
    for metadata_path in source.glob("ofertaativa-db-*/metadata.json"):
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if metadata.get("managed_by") == "ofertaativa-backup-v1" and metadata.get("result") == "success":
            managed.append(metadata_path)
    if not managed:
        raise RuntimeError("nenhum backup gerenciado disponivel para envio")
    config_stat = config.stat()
    if not config.is_file() or stat.S_IMODE(config_stat.st_mode) != 0o600:
        raise RuntimeError("configuracao rclone deve ser arquivo com modo 600")
    if os.name != "nt" and config_stat.st_uid != 0:
        raise RuntimeError("configuracao rclone deve pertencer ao root")
    return source, config


def run_rclone(source: Path, config: Path, remote: str, timeout: int) -> None:
    common = ["--config", str(config), "--checksum", "--transfers", "2"]
    commands = [
        ["/usr/bin/rclone", "copy", str(source), remote, "--immutable", *common],
        ["/usr/bin/rclone", "check", str(source), remote, "--one-way", *common],
    ]
    for command in commands:
        subprocess.run(command, check=True, timeout=timeout)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--lock-file", type=Path, default=DEFAULT_LOCK)
    parser.add_argument("--remote", default=DEFAULT_REMOTE)
    parser.add_argument("--timeout", type=int, default=1800)
    parser.add_argument("--execute", action="store_true")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not args.execute:
        raise SystemExit("backup externo exige --execute")
    if not args.remote.startswith("ofertaativa-r2:"):
        raise SystemExit("destino externo fora do remote dedicado")
    source, config = validate_inputs(args.source, args.config)
    if source != DEFAULT_SOURCE or config != DEFAULT_CONFIG:
        raise SystemExit("origem ou configuracao fora dos caminhos dedicados")
    with exclusive_lock(args.lock_file):
        run_rclone(source, config, args.remote, args.timeout)
    print("status=success")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"status=failed error={type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)
