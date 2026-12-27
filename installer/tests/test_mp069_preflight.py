#!/usr/bin/env python3
"""Suíte determinística offline de descoberta, propriedade e pré-verificação (MP-069)."""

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

from installer.discover import MANAGED_LABEL, DOMAIN_LABEL, SUITE_LABEL, collect_snapshot  # noqa: E402
from installer.preflight import EXPECTED_DNS_LABELS, run_preflight  # noqa: E402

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
            + [
                {"name": "@", "type": "MX", "value": "mail.imobos.win"},
                {"name": "@", "type": "TXT", "value": "v=spf1 -all"},
            ]
        },
        "clock": {"ntpSynced": True, "clockSkewSeconds": 0.4},
    }


def codes(report: dict) -> set[str]:
    return {c["code"] for c in report["checks"] if not c["passed"]}


def main() -> int:
    checks: dict[str, bool] = {}
    ip = "203.0.113.10"

    # 1. Instalação limpa homologada
    snap1 = collect_snapshot(probe=clean_fixture(), root_domain="imobos.win")
    rep1 = run_preflight(snap1, root_domain="imobos.win", target_ipv4=ip)
    checks["clean_install_passes"] = (
        rep1["status"] == "pass"
        and rep1["readOnly"] is True
        and rep1["mutatedHost"] is False
        and rep1["ownershipSummary"]["imobos_owned"] == 1
        and len(rep1["preservedForeignRecords"]) == 2
    )

    # 2. VPS alheia em produção (portas ocupadas + recursos foreign preservados)
    f2 = clean_fixture()
    f2["services"] = [{"name": "cliente_app", "labels": {}}]
    f2["portsInUse"] = [
        {"port": 80, "protocol": "tcp", "owner": "nginx_cliente", "labels": {}},
        {"port": 443, "protocol": "tcp", "owner": "nginx_cliente", "labels": {}},
    ]
    rep2 = run_preflight(collect_snapshot(probe=f2), target_ipv4=ip)
    checks["foreign_vps_preserved_and_port_conflict_fails"] = (
        rep2["status"] == "fail"
        and "PORT_CONFLICT_FOREIGN" in codes(rep2)
        and rep2["ownershipSummary"]["foreign"] == 1
        and rep2["ownershipSummary"]["imobos_owned"] == 0
    )

    # 3. Propriedade ambígua (nome colide sem label com.imobos.managed=true)
    f3 = clean_fixture()
    f3["services"] = [
        {"name": "klead_api", "labels": {}},
        {"name": "imobos_pg", "labels": {MANAGED_LABEL: "true", DOMAIN_LABEL: "outro.example"}},
    ]
    rep3 = run_preflight(collect_snapshot(probe=f3), target_ipv4=ip)
    checks["ambiguous_ownership_blocked"] = (
        rep3["status"] == "fail"
        and "AMBIGUOUS_OWNERSHIP" in codes(rep3)
        and rep3["ownershipSummary"]["ambiguous"] == 2
    )

    # 4. Plataforma incompatível (Debian 12 / aarch64)
    f4 = clean_fixture()
    f4["os"] = {"id": "debian", "versionId": "12", "arch": "aarch64"}
    rep4 = run_preflight(collect_snapshot(probe=f4), target_ipv4=ip)
    checks["incompatible_os_and_arch_fail"] = (
        rep4["status"] == "fail"
        and {"UNSUPPORTED_OS", "UNSUPPORTED_ARCH"}.issubset(codes(rep4))
    )

    # 5. Recursos insuficientes (2 vCPU / 7.8 GiB / 22 GiB)
    f5 = clean_fixture()
    f5["resources"] = {"vcpus": 2, "ramGiB": 7.8, "diskFreeGiB": 22.0}
    rep5 = run_preflight(collect_snapshot(probe=f5), target_ipv4=ip)
    checks["insufficient_resources_fail"] = (
        rep5["status"] == "fail"
        and {"INSUFFICIENT_CPU", "INSUFFICIENT_RAM", "INSUFFICIENT_DISK"}.issubset(codes(rep5))
    )

    # 6. Docker antigo (20.10.24) e permissão negada
    f6a = clean_fixture()
    f6a["docker"]["version"] = "20.10.24"
    rep6a = run_preflight(collect_snapshot(probe=f6a), target_ipv4=ip)
    f6b = clean_fixture()
    f6b["docker"] = {"installed": True, "accessible": False, "version": None, "swarmState": "unknown", "error": "permission denied"}
    rep6b = run_preflight(collect_snapshot(probe=f6b), target_ipv4=ip)
    checks["docker_old_and_permission_denied_fail"] = (
        "DOCKER_VERSION_TOO_OLD" in codes(rep6a)
        and "DOCKER_PERMISSION_DENIED" in codes(rep6b)
    )

    # 7. Conflitos DNS (CNAME + A no mesmo nome e IP divergente) + preservação MX/TXT
    f7 = clean_fixture()
    f7["dns"]["records"].append({"name": "crm", "type": "CNAME", "value": "other.example"})
    f7["dns"]["records"] = [
        {**r, "value": "198.51.100.99"} if r["name"] == "ads" and r["type"] == "A" else r
        for r in f7["dns"]["records"]
    ]
    rep7 = run_preflight(collect_snapshot(probe=f7), target_ipv4=ip)
    checks["dns_conflicts_detected_and_mx_txt_preserved"] = (
        rep7["status"] == "fail"
        and {"DNS_CNAME_CONFLICT", "DNS_IP_MISMATCH"}.issubset(codes(rep7))
        and len(rep7["preservedForeignRecords"]) == 2
    )

    # 8. Relógio dessincronizado (> 30s)
    f8 = clean_fixture()
    f8["clock"] = {"ntpSynced": False, "clockSkewSeconds": 120.0}
    rep8 = run_preflight(collect_snapshot(probe=f8), target_ipv4=ip)
    checks["clock_skew_fails"] = rep8["status"] == "fail" and "CLOCK_SKEW_EXCEEDED" in codes(rep8)

    # 9. Redação de segredos, determinismo e CLI real (exit 0 / exit 2)
    f9 = clean_fixture()
    f9["services"][0]["labels"]["api_key"] = "SECRET_SHOULD_NEVER_LEAK"
    f9["services"][0]["labels"]["db_password"] = "SUPER_SECRET_PWD"
    s9a = collect_snapshot(probe=f9)
    s9b = collect_snapshot(probe=deepcopy(f9))
    r9a = run_preflight(s9a, target_ipv4=ip)
    r9b = run_preflight(s9b, target_ipv4=ip)
    dump9 = json.dumps([s9a, r9a])
    with tempfile.TemporaryDirectory() as td:
        ok_fix = Path(td) / "ok.json"
        bad_fix = Path(td) / "bad.json"
        ok_fix.write_text(json.dumps(clean_fixture()), encoding="utf-8")
        bad_fix.write_text(json.dumps(f5), encoding="utf-8")
        cli_ok = subprocess.run(
            [sys.executable, "-m", "installer.preflight.cli", "--fixture", str(ok_fix), "--domain", "imobos.win", "--target-ip", ip],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        cli_bad = subprocess.run(
            [sys.executable, "-m", "installer.preflight.cli", "--fixture", str(bad_fix), "--domain", "imobos.win", "--target-ip", ip],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
    checks["secret_redaction_determinism_and_cli"] = (
        r9a["snapshotHash"] == r9b["snapshotHash"]
        and "SECRET_SHOULD_NEVER_LEAK" not in dump9
        and "SUPER_SECRET_PWD" not in dump9
        and "[REDACTED]" in dump9
        and cli_ok.returncode == 0
        and cli_bad.returncode == 2
    )

    # 10. Manifesto MP-007 + 3.505 originais + 17 artefatos congelados
    manifest_ok = any(c["code"] == "MANIFEST_OK" and c["passed"] for c in rep1["checks"])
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
    checks["manifest_mp007_originals_and_approved_manifest"] = (
        manifest_ok and orig_ok == 3505 and man_ok == 17 and man_total == 17
    )

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-069",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "readOnly": True,
        "mutatedHost": False,
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
    }
    out = MP_DIR / "_evidence/mp-069-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-069 | offline=True | readOnly=True | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
