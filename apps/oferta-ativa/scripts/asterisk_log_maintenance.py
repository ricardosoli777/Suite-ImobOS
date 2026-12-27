#!/usr/bin/env python3
"""Rotação e retenção seguras dos logs do Asterisk no Docker Swarm."""

from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import os
import re
import subprocess
from pathlib import Path
from typing import Iterator, Protocol, TextIO

SERVICE_LABEL = "com.docker.swarm.service.name=ofertaativa_asterisk"
LOG_DIR = "/var/log/asterisk"
DEFAULT_THRESHOLD = 100 * 1024 * 1024
DEFAULT_KEEP = 14
DEFAULT_LOCK = Path("/run/lock/ofertaativa-asterisk-log.lock")
MANAGED_ARCHIVE = re.compile(
    r"^ofertaativa-(messages\.log|queue_log)-(\d{8}T\d{6}Z)\.gz$"
)


class Runner(Protocol):
    def host(self, *args: str) -> str: ...
    def container(self, container_id: str, *args: str) -> str: ...


class DockerRunner:
    def host(self, *args: str) -> str:
        completed = subprocess.run(
            args, check=True, text=True, capture_output=True, timeout=60
        )
        return completed.stdout.strip()

    def container(self, container_id: str, *args: str) -> str:
        return self.host("/usr/bin/docker", "exec", container_id, *args)


@contextlib.contextmanager
def exclusive_lock(path: Path) -> Iterator[TextIO]:
    path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
    stream = path.open("a+", encoding="ascii")
    if os.name == "nt":
        import msvcrt

        if path.stat().st_size == 0:
            stream.write("0")
            stream.flush()
        stream.seek(0)
        try:
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            stream.close()
            raise RuntimeError("manutenção de log já está em andamento") from exc
    else:
        import fcntl

        try:
            fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            stream.close()
            raise RuntimeError("manutenção de log já está em andamento") from exc
    try:
        yield stream
    finally:
        if os.name == "nt":
            import msvcrt

            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl

            fcntl.flock(stream.fileno(), fcntl.LOCK_UN)
        stream.close()


def current_container(runner: Runner) -> str:
    output = runner.host(
        "/usr/bin/docker", "ps", "--filter", f"label={SERVICE_LABEL}",
        "--format", "{{.ID}}",
    )
    containers = [line.strip() for line in output.splitlines() if line.strip()]
    if len(containers) != 1:
        raise RuntimeError(f"esperado um contêiner Asterisk, encontrados {len(containers)}")
    return containers[0]


def managed_archives(names: list[str], basename: str) -> list[str]:
    selected = []
    for name in names:
        match = MANAGED_ARCHIVE.fullmatch(name)
        if match and match.group(1) == basename:
            selected.append(name)
    return sorted(selected, reverse=True)


def archives_to_remove(names: list[str], basename: str, keep: int) -> list[str]:
    if keep < 1:
        raise ValueError("keep deve ser pelo menos 1")
    return managed_archives(names, basename)[keep:]


def numbered_archives(names: list[str], basename: str) -> set[str]:
    pattern = re.compile(rf"^{re.escape(basename)}\.\d+$")
    return {name for name in names if pattern.fullmatch(name)}


def _list_log_names(runner: Runner, container_id: str) -> list[str]:
    listing = runner.container(
        container_id, "find", LOG_DIR, "-maxdepth", "1", "-type", "f", "-printf", "%f\n"
    )
    return [line.strip() for line in listing.splitlines() if line.strip()]


def _archive_rotated_file(
    runner: Runner, container_id: str, source_name: str, basename: str, timestamp: str
) -> str:
    source = f"{LOG_DIR}/{source_name}"
    archive = f"{LOG_DIR}/ofertaativa-{basename}-{timestamp}"
    runner.container(container_id, "test", "-f", source)
    runner.container(container_id, "test", "!", "-e", f"{archive}.gz")
    runner.container(container_id, "mv", "--", source, archive)
    runner.container(
        container_id, "ionice", "-c", "3", "nice", "-n", "19",
        "gzip", "-1", "--", archive,
    )
    runner.container(container_id, "gzip", "-t", f"{archive}.gz")
    return f"{archive}.gz"


def maintain_logs(
    runner: Runner,
    threshold_bytes: int = DEFAULT_THRESHOLD,
    keep: int = DEFAULT_KEEP,
    now: dt.datetime | None = None,
    execute: bool = False,
) -> dict[str, object]:
    if threshold_bytes < 1:
        raise ValueError("threshold deve ser positivo")
    if keep < 1:
        raise ValueError("keep deve ser pelo menos 1")
    container_id = current_container(runner)
    size = int(runner.container(
        container_id, "stat", "-c", "%s", f"{LOG_DIR}/messages.log"
    ))
    result: dict[str, object] = {
        "container_id": container_id,
        "active_size_bytes": size,
        "threshold_bytes": threshold_bytes,
        "rotated": False,
        "archives_created": [],
        "archives_removed": [],
    }
    if size < threshold_bytes or not execute:
        result["status"] = "below_threshold" if size < threshold_bytes else "dry_run"
        return result

    before_names = _list_log_names(runner, container_id)
    runner.container(container_id, "asterisk", "-rx", "logger rotate")
    after_names = _list_log_names(runner, container_id)
    timestamp = (now or dt.datetime.now(dt.timezone.utc)).astimezone(dt.timezone.utc)
    stamp = timestamp.strftime("%Y%m%dT%H%M%SZ")
    created = []
    for basename in ("messages.log", "queue_log"):
        new_numbered = numbered_archives(after_names, basename) - numbered_archives(
            before_names, basename
        )
        if len(new_numbered) != 1:
            raise RuntimeError(
                f"rotação de {basename} criou {len(new_numbered)} arquivos inesperados"
            )
        created.append(_archive_rotated_file(
            runner, container_id, new_numbered.pop(), basename, stamp
        ))

    names = _list_log_names(runner, container_id)
    removed: list[str] = []
    for basename in ("messages.log", "queue_log"):
        for name in archives_to_remove(names, basename, keep):
            # O nome já passou por regex fechada; nunca aceita caminho ou log ativo.
            runner.container(container_id, "rm", "--", f"{LOG_DIR}/{name}")
            removed.append(name)

    result.update({
        "status": "success",
        "rotated": True,
        "archives_created": created,
        "archives_removed": removed,
    })
    return result


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--execute", action="store_true")
    parser.add_argument("--threshold-mib", type=int, default=100)
    parser.add_argument("--keep", type=int, default=14)
    parser.add_argument("--lock-file", type=Path, default=DEFAULT_LOCK)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    with exclusive_lock(args.lock_file):
        result = maintain_logs(
            DockerRunner(),
            threshold_bytes=args.threshold_mib * 1024 * 1024,
            keep=args.keep,
            execute=args.execute,
        )
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
