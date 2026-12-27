#!/usr/bin/env python3
"""Suíte determinística offline de plano, aprovação, trava, estado e adoção (MP-070)."""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from installer.adapters.config import adopt_module_env, render_secret_file_template  # noqa: E402
from installer.discover import DOMAIN_LABEL, MANAGED_LABEL, SUITE_LABEL, collect_snapshot  # noqa: E402
from installer.plan import build_install_plan, create_approval, verify_approval  # noqa: E402
from installer.plan.planner import PlanBlockedError  # noqa: E402
from installer.preflight import EXPECTED_DNS_LABELS, run_preflight  # noqa: E402
from installer.state import InstallerLock, InstallerLockError, StateStore  # noqa: E402

MP_DIR = ROOT / "docs" / "master-plan"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean_fixture(domain: str = "imobos.win", ip: str = "203.0.113.10") -> dict:
    return {
        "rootDomain": domain,
        "os": {"id": "ubuntu", "versionId": "24.04", "prettyName": "Ubuntu 24.04.4 LTS", "arch": "x86_64"},
        "resources": {"vcpus": 8, "ramGiB": 16.0, "diskFreeGiB": 180.0, "diskTotalGiB": 200.0},
        "docker": {"installed": True, "accessible": True, "version": "28.5.1", "swarmState": "active", "error": None},
        "portsInUse": [],
        "services": [
            {
                "name": "imobos_core",
                "labels": {MANAGED_LABEL: "true", SUITE_LABEL: "imobos", DOMAIN_LABEL: domain},
            }
        ],
        "networks": [],
        "volumes": [],
        "dns": {
            "records": [
                {"name": lbl, "type": "A", "value": ip, "proxied": False}
                for lbl in EXPECTED_DNS_LABELS
            ]
        },
        "clock": {"ntpSynced": True, "clockSkewSeconds": 0.5},
    }


def main() -> int:
    checks: dict[str, bool] = {}
    ip = "203.0.113.10"

    # 1. Plano determinístico com planHash estável, www redirect, 16 digests e bloqueio se preflight=fail
    snap = collect_snapshot(probe=clean_fixture(), root_domain="imobos.win")
    pf_ok = run_preflight(snap, root_domain="imobos.win", target_ipv4=ip)
    plan1 = build_install_plan(snap, pf_ok, root_domain="imobos.win", target_ipv4=ip)
    plan2 = build_install_plan(deepcopy(snap), deepcopy(pf_ok), root_domain="imobos.win", target_ipv4=ip)

    bad_fix = clean_fixture()
    bad_fix["resources"]["vcpus"] = 2
    pf_bad = run_preflight(collect_snapshot(probe=bad_fix), root_domain="imobos.win", target_ipv4=ip)
    blocked = False
    try:
        build_install_plan(snap, pf_bad, root_domain="imobos.win", target_ipv4=ip)
    except PlanBlockedError:
        blocked = True

    checks["deterministic_plan_16_digests_and_block_on_fail"] = (
        plan1["planHash"] == plan2["planHash"]
        and len(plan1["pinnedImages"]) == 16
        and any(r["recordName"] == "www" and r["type"] == "CNAME" and r["proxied"] is True for r in plan1["dnsPlan"])
        and blocked is True
    )

    # 2. Aprovação válida vs invalidação automática ao mudar IP/domínio/módulo
    approval = create_approval(plan1, "Rica")
    ok_app, reason_ok = verify_approval(plan1, approval)

    plan_ip_changed = build_install_plan(snap, pf_ok, root_domain="imobos.win", target_ipv4="198.51.100.7")
    bad_app_ip, reason_ip = verify_approval(plan_ip_changed, approval)

    plan_mod_changed = build_install_plan(snap, pf_ok, root_domain="imobos.win", target_ipv4=ip, modules=["core", "klead"])
    bad_app_mod, reason_mod = verify_approval(plan_mod_changed, approval)

    tampered = deepcopy(plan1)
    tampered["targetIpv4"] = "198.51.100.9"
    bad_tamp, reason_tamp = verify_approval(tampered, approval)

    checks["approval_binding_and_invalidation_on_change"] = (
        ok_app and reason_ok == "APPROVED"
        and not bad_app_ip and reason_ip == "PLAN_HASH_MISMATCH"
        and not bad_app_mod and reason_mod == "PLAN_HASH_MISMATCH"
        and not bad_tamp and reason_tamp == "PLAN_TAMPERED"
    )

    # 3. Trava exclusiva contra concorrência
    with tempfile.TemporaryDirectory() as td:
        lock_file = Path(td) / "installer.lock"
        concurrent_blocked = False
        with InstallerLock(lock_file, "op-1"):
            try:
                with InstallerLock(lock_file, "op-2"):
                    pass
            except InstallerLockError:
                concurrent_blocked = True
        reacquired = False
        with InstallerLock(lock_file, "op-3"):
            reacquired = True
        checks["exclusive_lock_blocks_concurrency"] = (
            concurrent_blocked and reacquired and not lock_file.exists()
        )

        # 4. Estado privado atômico e retomada somente com mesmo planHash
        state_file = Path(td) / "state.json"
        store = StateStore(state_file)
        store.init_state(operation_id="op-1", plan_hash=plan1["planHash"], root_domain="imobos.win")
        store.record_step("preflight", "completed", {"api_key": "LEAK_ME_NOT", "status": "pass"})
        can_same, r_same = store.can_resume(plan1["planHash"])
        can_diff, r_diff = store.can_resume(plan_ip_changed["planHash"])
        state_raw = state_file.read_text(encoding="utf-8")
        checks["private_atomic_state_and_resume_guard"] = (
            can_same and r_same == "RESUME_ALLOWED"
            and not can_diff and r_diff == "PLAN_HASH_CHANGED_REPLAN_REQUIRED"
            and "LEAK_ME_NOT" not in state_raw
            and "[REDACTED]" in state_raw
        )

        # 5 & 6. Adoção segura de .env existente sem sobrescrever + ocultação de segredos
        env_file = Path(td) / "dmflow.env"
        original_env = (
            "JWT_SECRET=super-secret-jwt-123\n"
            "GMAIL_USER=avisos@imobos.win\n"
            "GMAIL_APP_PASSWORD=abcd-efgh-ijkl-mnop\n"
            "RESEND_API_KEY=re_old_legacy_key\n"
            "PORT=3001\n"
        )
        env_file.write_text(original_env, encoding="utf-8")
        report = adopt_module_env(
            "dmflow",
            env_file,
            required_keys=["DATABASE_URL", "JWT_SECRET"],
            desired_defaults={"PORT": "3002"},
        )
        dump = json.dumps([plan1, approval, report])
        checks["env_adoption_preserves_and_redacts_secrets"] = (
            env_file.read_text(encoding="utf-8") == original_env
            and report["mutatedSourceEnv"] is False
            and report["keys"]["JWT_SECRET"]["status"] == "preserved_existing"
            and report["keys"]["GMAIL_USER"]["status"] == "adopted_mapped"
            and report["keys"]["RESEND_API_KEY"]["status"] == "legacy_archived_unused"
            and report["keys"]["PORT"]["status"] == "conflict_requires_decision"
            and report["keys"]["DATABASE_URL"]["status"] == "missing_required"
            and "super-secret-jwt-123" not in dump
            and "abcd-efgh-ijkl-mnop" not in dump
            and "re_old_legacy_key" not in dump
        )
        checks["no_secrets_in_plan_approval_or_reports"] = (
            plan1["redacted"] is True and "super-secret-jwt-123" not in state_raw
        )

        # 7. Template *_FILE sem valores reais
        tpl = render_secret_file_template("klead", ["DASHBOARD_SECRET", "ZERNIO_API_KEY_FILE"])
        checks["secret_file_template_no_real_values"] = (
            "DASHBOARD_SECRET_FILE=/run/secrets/klead_dashboard_secret" in tpl
            and "ZERNIO_API_KEY_FILE=/run/secrets/klead_zernio_api_key" in tpl
        )

        # 8. CLI real do planner com geração e aprovação
        fix_path = Path(td) / "snap.json"
        plan_out = Path(td) / "plan.json"
        app_out = Path(td) / "approval.json"
        fix_path.write_text(json.dumps(clean_fixture()), encoding="utf-8")
        cli_proc = subprocess.run(
            [
                sys.executable, "-m", "installer.plan.cli",
                "--fixture", str(fix_path),
                "--domain", "imobos.win",
                "--target-ip", ip,
                "--out", str(plan_out),
                "--approve-by", "Rica",
                "--approve-out", str(app_out),
            ],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        cli_plan = json.loads(plan_out.read_text(encoding="utf-8")) if plan_out.is_file() else {}
        cli_app = json.loads(app_out.read_text(encoding="utf-8")) if app_out.is_file() else {}
        checks["plan_cli_generates_and_approves"] = (
            cli_proc.returncode == 0
            and cli_plan.get("planHash") == cli_app.get("planHash")
            and bool(cli_plan.get("planHash"))
        )

    # 9. Regressão MP-069
    reg = subprocess.run(
        [sys.executable, str(ROOT / "installer/tests/test_mp069_preflight.py")],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    checks["regression_mp069_10_of_10"] = reg.returncode == 0 and "checks=10/10" in reg.stdout

    # 10. Integridade 3.505 originais e 17 artefatos congelados
    base = json.loads((ROOT / "docs/fase-001/evidencias/baseline-files.json").read_text(encoding="utf-8"))
    orig_entries = base if isinstance(base, list) else base.get("files", [])
    orig_ok = sum(
        1
        for e in orig_entries
        if (ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))).is_file()
        and sha256_file(ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))) == e.get("sha256")
    )
    manifest = json.loads((MP_DIR / "_evidence/artifact-sha256.json").read_text(encoding="utf-8"))
    man_ok = 0
    man_total = 0
    for sec in ("artifacts", "evidence"):
        for e in manifest[sec]:
            man_total += 1
            p = MP_DIR / e["path"]
            if p.is_file() and sha256_file(p) == e["sha256"]:
                man_ok += 1
    checks["originals_and_approved_manifest_intact"] = orig_ok == 3505 and man_ok == 17 and man_total == 17

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-070",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
    }
    out = MP_DIR / "_evidence/mp-070-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-070 | offline=True | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
