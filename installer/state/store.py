"""Persistência atômica e privada do estado do instalador (sem segredos)."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from installer.discover.ownership import redact_secrets


class StateStore:
    """Gerencia `state.json` versionado com gravação atômica e checagem de retomada."""

    def __init__(self, state_path: Path) -> None:
        self.state_path = Path(state_path)

    def load(self) -> dict[str, Any] | None:
        if not self.state_path.is_file():
            return None
        return json.loads(self.state_path.read_text(encoding="utf-8"))

    def init_state(self, *, operation_id: str, plan_hash: str, root_domain: str) -> dict[str, Any]:
        state = {
            "schemaVersion": "1.0.0",
            "operationId": operation_id,
            "planHash": plan_hash,
            "rootDomain": root_domain,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "steps": {},
        }
        self.save(state)
        return state

    def record_step(self, step: str, status: str, details: dict[str, Any] | None = None) -> dict[str, Any]:
        state = self.load()
        if state is None:
            raise RuntimeError("Estado não inicializado antes de record_step().")
        state["steps"][step] = {
            "status": status,
            "recordedAt": datetime.now(timezone.utc).isoformat(),
            "details": redact_secrets(details or {}),
        }
        state["updatedAt"] = datetime.now(timezone.utc).isoformat()
        self.save(state)
        return state

    def can_resume(self, expected_plan_hash: str) -> tuple[bool, str]:
        state = self.load()
        if state is None:
            return False, "STATE_NOT_FOUND"
        if str(state.get("planHash") or "") != expected_plan_hash:
            return False, "PLAN_HASH_CHANGED_REPLAN_REQUIRED"
        return True, "RESUME_ALLOWED"

    def save(self, state: dict[str, Any]) -> None:
        safe = redact_secrets(state)
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.state_path.with_suffix(self.state_path.suffix + ".tmp")
        tmp_path.write_text(json.dumps(safe, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        try:
            os.chmod(tmp_path, 0o600)
        except OSError:
            pass
        os.replace(tmp_path, self.state_path)
        try:
            os.chmod(self.state_path, 0o600)
        except OSError:
            pass
