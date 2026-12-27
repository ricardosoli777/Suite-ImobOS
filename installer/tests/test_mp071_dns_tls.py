#!/usr/bin/env python3
"""Suíte determinística offline de DNS/TLS idempotentes (MP-071)."""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from installer.adapters.dns import build_desired_dns_records, reconcile_dns, rollback_dns  # noqa: E402
from installer.adapters.tls import (  # noqa: E402
    ACME_PROD_CA,
    ACME_STAGING_CA,
    build_traefik_routes,
    evaluate_acme_promotion,
    evaluate_cert_renewal,
    rollback_traefik_routes,
)

MP_DIR = ROOT / "docs" / "master-plan"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    checks: dict[str, bool] = {}
    ip = "203.0.113.10"

    existing_base = [
        {"id": "ext-mx-1", "name": "imobos.win", "type": "MX", "value": "mail.imobos.win", "proxied": False, "ttl": "auto"},
        {"id": "ext-txt-1", "name": "_dmarc.imobos.win", "type": "TXT", "value": "v=DMARC1; p=reject", "proxied": False, "ttl": "auto"},
        {"id": "ext-caa-1", "name": "imobos.win", "type": "CAA", "value": "0 issue letsencrypt.org", "proxied": False, "ttl": "auto"},
        {"id": "ext-cname-dash", "name": "dashboard.imobos.win", "type": "CNAME", "value": "www.imobos.win", "proxied": True, "ttl": "auto"},
    ]

    # 1. Criação inicial idempotente (7 A DNS only + CNAME www Com proxy) e 2ª execução = 0 criações/atualizações
    desired, warns = build_desired_dns_records(root_domain="imobos.win", target_ipv4=ip)
    run1 = reconcile_dns(existing_base, desired, mode="cloudflare", token_valid=True)
    owned = set(run1["journal"]["ownedRecordIds"])
    run2 = reconcile_dns(run1["resultingRecords"], desired, mode="cloudflare", token_valid=True, owned_ids=owned)
    res_names = {r["id"] for r in run1["resultingRecords"]}
    checks["idempotent_dns_create_and_preserve_external"] = (
        run1["status"] == "ok"
        and len(run1["created"]) == 8
        and len(warns) == 0
        and run2["status"] == "ok"
        and len(run2["created"]) == 0
        and len(run2["updated"]) == 0
        and len(run2["noop"]) == 8
        and {"ext-mx-1", "ext-txt-1", "ext-caa-1", "ext-cname-dash"}.issubset(res_names)
    )

    # 2. AAAA bloqueado quando não verificado e aceito quando verificado
    d_unv, w_unv = build_desired_dns_records(root_domain="imobos.win", target_ipv4=ip, target_ipv6="2001:db8::1", ipv6_verified=False)
    d_ver, w_ver = build_desired_dns_records(root_domain="imobos.win", target_ipv4=ip, target_ipv6="2001:db8::1", ipv6_verified=True)
    checks["aaaa_only_when_ipv6_verified"] = (
        not any(r["type"] == "AAAA" for r in d_unv)
        and len(w_unv) == 7
        and sum(1 for r in d_ver if r["type"] == "AAAA") == 7
        and len(w_ver) == 0
    )

    # 3. Conflito CNAME no mesmo nome bloqueado sem apagar externo
    with_cname_conflict = existing_base + [
        {"id": "ext-crm-cname", "name": "crm.imobos.win", "type": "CNAME", "value": "terceiro.example", "proxied": True, "ttl": "auto"}
    ]
    c_run = reconcile_dns(with_cname_conflict, desired, mode="cloudflare", token_valid=True)
    checks["cname_conflict_blocked_preserving_external"] = (
        c_run["status"] == "fail"
        and any(c["code"] == "DNS_CNAME_CONFLICT" and c["name"] == "crm.imobos.win" for c in c_run["conflicts"])
        and any(r.get("id") == "ext-crm-cname" for r in c_run["resultingRecords"])
    )

    # 4. Modo manual gera instruções em pt-BR sem exigir token
    m_run = reconcile_dns(existing_base, desired, mode="manual", token_valid=False)
    checks["manual_mode_generates_instructions_without_token"] = (
        m_run["status"] == "manual_instructions"
        and m_run["mutated"] is False
        and len(m_run["instructions"]) == 8
    )

    # 5. Token inválido falha sem mutação
    t_run = reconcile_dns(existing_base, desired, mode="cloudflare", token_valid=False)
    checks["invalid_token_fails_without_mutation"] = (
        t_run["status"] == "fail"
        and t_run["errorCode"] == "DNS_TOKEN_INVALID"
        and t_run["mutated"] is False
        and len(t_run["resultingRecords"]) == len(existing_base)
    )

    # 6. Rollback DNS remove apenas registros próprios
    rolled = rollback_dns(run1["resultingRecords"], run1["journal"])
    checks["dns_rollback_removes_only_owned"] = (
        len(rolled) == len(existing_base)
        and {r["id"] for r in rolled} == {"ext-mx-1", "ext-txt-1", "ext-caa-1", "ext-cname-dash"}
    )

    # 7. Traefik: ACME staging obrigatório antes de produção
    promo_fail = evaluate_acme_promotion({"passed": False}, dns_verified=True, prod_authorized=True)
    promo_nodns = evaluate_acme_promotion({"passed": True}, dns_verified=False, prod_authorized=True)
    promo_noauth = evaluate_acme_promotion({"passed": True}, dns_verified=True, prod_authorized=False)
    promo_ok = evaluate_acme_promotion({"passed": True}, dns_verified=True, prod_authorized=True)
    checks["acme_staging_required_before_prod"] = (
        promo_fail["allowed"] is False and promo_fail["code"] == "ACME_STAGING_FAILED" and promo_fail["caServer"] == ACME_STAGING_CA
        and promo_nodns["allowed"] is False and promo_nodns["code"] == "DNS_NOT_VERIFIED"
        and promo_noauth["allowed"] is False and promo_noauth["code"] == "PROD_NOT_AUTHORIZED"
        and promo_ok["allowed"] is True and promo_ok["caServer"] == ACME_PROD_CA
    )

    # 8. Renovação, rotas exatas sem expor módulos desativados e rollback de rotas
    routes_partial = build_traefik_routes(root_domain="imobos.win", enabled_modules=["core", "klead"])
    ext_route = {"id": "foreign-app", "host": "other.example", "managedBy": "external"}
    rolled_routes = rollback_traefik_routes([ext_route] + routes_partial, [])
    checks["cert_renewal_exact_routes_and_rollback"] = (
        evaluate_cert_renewal(20) == "RENEWAL_REQUIRED"
        and evaluate_cert_renewal(60) == "VALID"
        and {r["host"] for r in routes_partial} == {"imobos.win", "crm.imobos.win"}
        and all(not r["wildcard"] for r in routes_partial)
        and [r["id"] for r in rolled_routes] == ["foreign-app"]
    )

    # 9. Regressão MP-069 e MP-070
    r69 = subprocess.run([sys.executable, str(ROOT / "installer/tests/test_mp069_preflight.py")], cwd=str(ROOT), capture_output=True, text=True)
    r70 = subprocess.run([sys.executable, str(ROOT / "installer/tests/test_mp070_plan_state_config.py")], cwd=str(ROOT), capture_output=True, text=True)
    checks["regression_mp069_and_mp070_pass"] = (
        r69.returncode == 0 and "checks=10/10" in r69.stdout
        and r70.returncode == 0 and "checks=10/10" in r70.stdout
    )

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
        "taskId": "MP-071",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
    }
    out = MP_DIR / "_evidence/mp-071-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-071 | offline=True | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
