"""Trava exclusiva atômica contra execuções concorrentes do instalador (MP-070)."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path


class InstallerLockError(RuntimeError):
    """Levantado quando outra operação já detém a trava do instalador."""


class InstallerLock:
    """Context manager que cria arquivo de trava com `O_CREAT | O_EXCL`."""

    def __init__(self, lock_path: Path, operation_id: str) -> None:
        self.lock_path = Path(lock_path)
        self.operation_id = operation_id
        self._acquired = False

    def acquire(self) -> None:
        self.lock_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            fd = os.open(str(self.lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError as exc:
            existing = ""
            try:
                existing = self.lock_path.read_text(encoding="utf-8", errors="ignore").strip()
            except OSError:
                pass
            raise InstallerLockError(f"Trava já ativa em {self.lock_path}: {existing}") from exc

        payload = json.dumps(
            {
                "operationId": self.operation_id,
                "pid": os.getpid(),
                "acquiredAt": datetime.now(timezone.utc).isoformat(),
            },
            ensure_ascii=False,
        )
        try:
            os.write(fd, payload.encode("utf-8"))
        finally:
            os.close(fd)
        self._acquired = True

    def release(self) -> None:
        if not self._acquired:
            return
        try:
            self.lock_path.unlink(missing_ok=True)
        finally:
            self._acquired = False

    def __enter__(self) -> "InstallerLock":
        self.acquire()
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.release()
