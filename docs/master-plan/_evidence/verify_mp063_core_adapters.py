#!/usr/bin/env python3
"""Verificação automatizada da tarefa MP-063 (adaptadores somente leitura do Core)."""

from __future__ import annotations

import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MP_DIR = ROOT / "docs" / "master-plan"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    checks: dict[str, bool] = {}

    r_adapters = subprocess.run(
        ["node", "--test", "tests/contracts/modules/module-adapters.test.mjs"],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    checks["contract_tests_9_of_9"] = r_adapters.returncode == 0 and "pass 9" in r_adapters.stdout

    r_reg = subprocess.run(
        ["node", "--test", "apps/core/tests/module-registry.test.mjs"],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    checks["core_registry_tests_4_of_4"] = r_reg.returncode == 0 and "pass 4" in r_reg.stdout

    base = json.loads((ROOT / "docs/fase-001/evidencias/baseline-files.json").read_text(encoding="utf-8"))
    orig_entries = base if isinstance(base, list) else base.get("files", [])
    orig_ok = sum(
        1
        for e in orig_entries
        if (ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))).is_file()
        and sha256_file(ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))) == e.get("sha256")
    )
    checks["originals_3505_intact"] = orig_ok == 3505 and len(orig_entries) == 3505

    manifest = json.loads((MP_DIR / "_evidence/artifact-sha256.json").read_text(encoding="utf-8"))
    man_ok = 0
    man_total = 0
    for sec in ("artifacts", "evidence"):
        for e in manifest[sec]:
            man_total += 1
            p = MP_DIR / e["path"]
            if p.is_file() and sha256_file(p) == e["sha256"]:
                man_ok += 1
    checks["approved_manifest_17_intact"] = man_ok == 17 and man_total == 17

    forbidden = [
        str(p.relative_to(ROOT))
        for p in (ROOT / "apps/core").rglob("*")
        if p.is_dir() and p.name in {"node_modules", ".next", "__pycache__"}
    ]
    checks["apps_core_clean"] = len(forbidden) == 0

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-063",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
    }
    out = MP_DIR / "_evidence/mp-063-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-063 | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    if not checks["contract_tests_9_of_9"]:
        print(r_adapters.stdout, r_adapters.stderr)
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
