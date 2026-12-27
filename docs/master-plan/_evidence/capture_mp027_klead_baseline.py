"""Captura a referência comportamental preservada do KLEAD (MP-027).

Executa os 36 arquivos test_*.py de apps/klead/dashboard/backend/tests/ com
rede externa bloqueada (.local-mp004/guard), cache/logs/XML exclusivamente em
.local-mp004/mp027-cache/ e zero alteração em apps/klead/.

Grava:
  docs/master-plan/_evidence/mp-027-klead-baseline.json
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
LAB = ROOT / ".local-mp004"
KLEAD_ROOT = ROOT / "apps/klead"
BACKEND = KLEAD_ROOT / "dashboard/backend"
TESTS_DIR = BACKEND / "tests"
ARTIFACT_MANIFEST_PATH = ROOT / "docs/master-plan/_evidence/artifact-sha256.json"
BASELINE_PATH = ROOT / "docs/fase-001/evidencias/baseline-files.json"
OUTPUT_PATH = ROOT / "docs/master-plan/_evidence/mp-027-klead-baseline.json"

DOMAIN_MAP: dict[str, list[str]] = {
    "sdr_respostas_ia": [
        "test_responder_service.py",
        "test_prompt_injection_guardrails.py",
    ],
    "followup_agendamento": [
        "test_scheduler.py",
        "test_confirmation_service.py",
    ],
    "roleta_atribuicao": [
        "test_assignment_roleta.py",
    ],
    "envio_individual_evolution": [
        "test_outbound_routing.py",
        "test_evolution_service_qr.py",
        "test_reconnect_cache.py",
    ],
    "inbox_webhooks_polls": [
        "test_webhook_inbound_flow.py",
        "test_inbox_polls.py",
        "test_webhook_secret_rotation.py",
        "test_identity_resolver.py",
        "test_identity_alias_pg_service.py",
    ],
    "crm_funil_historico": [
        "test_crm_history_archive.py",
        "test_crm_source_meta.py",
        "test_crm_waitlist_persistence.py",
        "test_pg_services.py",
        "test_perf_hot_paths.py",
    ],
    "meta_direto_oauth_capi": [
        "test_meta_webhooks.py",
        "test_meta_oauth_instance_scope.py",
        "test_meta_oauth_refresh.py",
        "test_meta_capi_transport_independence.py",
        "test_meta_graph_v27.py",
        "test_meta_ads_explorer.py",
        "test_meta_bsuid.py",
        "test_meta_status.py",
    ],
    "auth_seguranca_billing": [
        "test_2fa.py",
        "test_audit_trail.py",
        "test_billing_webhook.py",
        "test_email_verification.py",
        "test_instance_ownership_integrity.py",
        "test_security_fixes.py",
    ],
    "disparos_e_gating_referencia_pre_mp028": [
        "test_campaign_disparador.py",
        "test_plan_gating.py",
        "test_plans_features.py",
        "test_lite_endpoint_gating.py",
    ],
}

KEY_FILES = [
    "apps/klead/dashboard/backend/services/campaign_service.py",
    "apps/klead/dashboard/backend/routers/instances.py",
    "apps/klead/dashboard/backend/services/plans.py",
    "apps/klead/dashboard/backend/main.py",
    "apps/klead/dashboard/backend/core/state.py",
    "apps/klead/dashboard/backend/routers/meta_oauth.py",
    "apps/klead/dashboard/backend/routers/webhook.py",
    "apps/klead/dashboard/backend/services/responder_service.py",
    "apps/klead/dashboard/backend/services/scheduler.py",
    "apps/klead/dashboard/backend/services/assignment_service.py",
    "apps/klead/dashboard/backend/services/outbound_routing.py",
    "apps/klead/dashboard/frontend/app/instances/[id]/page.tsx",
    "apps/klead/dashboard/frontend/lib/api.ts",
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def isolated_env(state_dir: Path) -> dict[str, str]:
    state_dir.mkdir(parents=True, exist_ok=True)
    keys = {
        "SYSTEMROOT", "WINDIR", "PATH", "PATHEXT", "COMSPEC",
        "SYSTEMDRIVE", "PROGRAMFILES", "PROGRAMFILES(X86)", "OS",
        "PROCESSOR_ARCHITECTURE",
    }
    env = {k: v for k, v in os.environ.items() if k.upper() in keys}
    for k in ("HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TMP", "TEMP",
              "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME"):
        env[k] = str(state_dir)
    env.update(
        CI="true",
        PYTHONUTF8="1",
        PYTHONDONTWRITEBYTECODE="1",
        PYTEST_DISABLE_PLUGIN_AUTOLOAD="1",
        PYTHONPATH=f"{LAB / 'guard'}{os.pathsep}{BACKEND}",
    )
    return env


def main() -> int:
    # 1. Manifesto aprovado e originais intactos
    artifact_manifest = json.loads(ARTIFACT_MANIFEST_PATH.read_text("utf-8"))
    mp_dir = ROOT / "docs/master-plan"
    for entry in artifact_manifest["artifacts"] + artifact_manifest["evidence"]:
        p = mp_dir / entry["path"]
        assert p.exists() and sha256_file(p) == entry["sha256"] and p.stat().st_size == entry["bytes"], (
            f"Manifesto aprovado violado: {entry['path']}"
        )
    approved_count = len(artifact_manifest["artifacts"]) + len(artifact_manifest["evidence"])

    baseline = json.loads(BASELINE_PATH.read_text("utf-8-sig"))["files"]
    assert len(baseline) == 3505
    for item in baseline:
        p = ROOT / item["path"]
        assert p.exists() and sha256_file(p) == item["sha256"], f"Original alterado: {item['path']}"

    # 2. Conferir cobertura exata de todos os arquivos test_*.py (0 faltantes, 0 duplicados)
    actual_tests = sorted(p.name for p in TESTS_DIR.glob("test_*.py"))
    mapped_list = [f for files in DOMAIN_MAP.values() for f in files]
    assert len(mapped_list) == len(set(mapped_list)), "Duplicata no DOMAIN_MAP"
    assert set(mapped_list) == set(actual_tests), (
        f"Cobertura divergente: faltando={sorted(set(actual_tests) - set(mapped_list))}, "
        f"extras={sorted(set(mapped_list) - set(actual_tests))}"
    )

    # 3. Executar pytest isolado
    cache_dir = LAB / "mp027-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    xml_path = cache_dir / "klead.xml"
    log_path = cache_dir / "mp027-klead.log"

    with log_path.open("wb") as log_fh:
        proc = subprocess.run(
            [
                str(LAB / "klead-venv/Scripts/pytest.exe"),
                "-q",
                "-o", f"cache_dir={cache_dir / 'pytest'}",
                f"--junitxml={xml_path}",
            ],
            cwd=BACKEND,
            env=isolated_env(cache_dir / "state"),
            stdout=log_fh,
            stderr=subprocess.STDOUT,
            timeout=180,
        )

    assert xml_path.exists(), f"JUnit XML não gerado: {xml_path}"
    tree = ET.parse(xml_path)
    root_el = tree.getroot()
    suites = [root_el] if root_el.tag == "testsuite" else list(root_el.findall("testsuite"))
    total_tests = sum(int(s.attrib.get("tests", 0)) for s in suites)
    total_failures = sum(int(s.attrib.get("failures", 0)) for s in suites)
    total_errors = sum(int(s.attrib.get("errors", 0)) for s in suites)
    total_skipped = sum(int(s.attrib.get("skipped", 0)) for s in suites)
    total_passed = total_tests - total_failures - total_errors - total_skipped

    assert proc.returncode == 0, f"pytest exitCode={proc.returncode}"
    assert total_tests == 499 and total_passed == 499, (
        f"Contagem divergente: tests={total_tests}, passed={total_passed}, "
        f"failures={total_failures}, errors={total_errors}, skipped={total_skipped}"
    )
    assert total_failures == 0 and total_errors == 0 and total_skipped == 0

    # 4. Agregar por arquivo e por domínio
    per_file: dict[str, dict[str, int]] = defaultdict(lambda: {"tests": 0, "passed": 0, "failures": 0, "errors": 0, "skipped": 0})
    for tc in root_el.iter("testcase"):
        classname = tc.attrib.get("classname", "")
        parts = classname.split(".")
        # ex.: tests.test_responder_service ou tests.test_security_fixes.SomeClass
        fname = next((p + ".py" for p in parts if p.startswith("test_")), None)
        assert fname in DOMAIN_MAP_FILES if False else (fname is not None and fname in set(actual_tests)), (
            f"Não foi possível mapear classname='{classname}' para arquivo test_*.py"
        )
        per_file[fname]["tests"] += 1
        if tc.find("failure") is not None:
            per_file[fname]["failures"] += 1
        elif tc.find("error") is not None:
            per_file[fname]["errors"] += 1
        elif tc.find("skipped") is not None:
            per_file[fname]["skipped"] += 1
        else:
            per_file[fname]["passed"] += 1

    domains_report = {}
    domain_sum = 0
    for domain, files in DOMAIN_MAP.items():
        d_tests = sum(per_file[f]["tests"] for f in files)
        d_passed = sum(per_file[f]["passed"] for f in files)
        d_failures = sum(per_file[f]["failures"] for f in files)
        d_errors = sum(per_file[f]["errors"] for f in files)
        d_skipped = sum(per_file[f]["skipped"] for f in files)
        domain_sum += d_tests
        domains_report[domain] = {
            "preserved": domain != "disparos_e_gating_referencia_pre_mp028",
            "tests": d_tests,
            "passed": d_passed,
            "failures": d_failures,
            "errors": d_errors,
            "skipped": d_skipped,
            "files": {f: dict(per_file[f]) for f in files},
        }
    assert domain_sum == 499, f"Soma dos domínios={domain_sum} != 499"

    # 5. SHA-256 dos arquivos-chave pré-MP-028/029/030
    key_hashes = {}
    for rel in KEY_FILES:
        p = ROOT / rel
        assert p.exists(), f"Arquivo-chave ausente: {rel}"
        key_hashes[rel] = {
            "bytes": p.stat().st_size,
            "sha256": sha256_file(p),
        }

    # 6. Confirmar apps/ limpo
    dirty = subprocess.check_output(
        ["git", "-C", str(ROOT), "status", "--short", "--", "apps/"],
        text=True,
        encoding="utf-8",
    ).strip()
    assert not dirty, f"apps/ ficou sujo:\n{dirty}"

    output = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-027",
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "kleadSourceCommit": "5b66c06c5052",
        "externalNetworkBlocked": True,
        "approvedManifestIntact": True,
        "approvedManifestEntriesChecked": approved_count,
        "originalsIntact": f"{len(baseline)}/{len(baseline)}",
        "appsWorktreeClean": True,
        "totals": {
            "testFiles": len(actual_tests),
            "domains": len(DOMAIN_MAP),
            "tests": total_tests,
            "passed": total_passed,
            "failures": total_failures,
            "errors": total_errors,
            "skipped": total_skipped,
            "exitCode": proc.returncode,
        },
        "domains": domains_report,
        "keyFileHashes": key_hashes,
    }
    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-027 OK | files={len(actual_tests)}/36 | tests={total_passed}/{total_tests} | "
        f"failures={total_failures} | errors={total_errors} | skipped={total_skipped} | "
        f"key_files={len(key_hashes)} | approved_manifest={approved_count}/{approved_count} | apps_clean=True"
    )
    for dom, rep in domains_report.items():
        tag = "PRESERVADO" if rep["preserved"] else "REF_PRE_MP028"
        print(f"  - [{tag}] {dom}: {rep['passed']}/{rep['tests']} ({len(rep['files'])} arq.)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
