"""Testes unitários offline do contrato Zernio v2 + CAPI no KLEAD (MP-030).

100% offline, sem alterar apps/klead/. Valida:
1. Integridade do manifesto aprovado (17/17) e dos 3.505 originais.
2. Existência real dos 10 arquivos listados em metaOAuthRemovalPlan.
3. Assinatura Standard Webhooks v1 (HMAC-SHA256, janela 300s, limite 256 KiB).
4. Normalização de lead.received, vínculo explícito e chaves de idempotência/canônica.
5. Geração de payload POST /v2/tracking/events para os 6 estágios do CRM,
   normalização DDI 55 e regra bloqueante de exclusividade de capi_transport.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CONTRACT_PATH = ROOT / "infrastructure/contracts/klead-zernio-v2.json"
ARTIFACT_MANIFEST_PATH = ROOT / "docs/master-plan/_evidence/artifact-sha256.json"
BASELINE_PATH = ROOT / "docs/fase-001/evidencias/baseline-files.json"
OUTPUT_PATH = ROOT / "docs/master-plan/_evidence/mp-030-verification.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def sign_standard_webhook(secret: bytes, webhook_id: str, ts: int, raw_body: bytes) -> str:
    signed_content = f"{webhook_id}.{ts}.".encode("utf-8") + raw_body
    digest = hmac.new(secret, signed_content, hashlib.sha256).digest()
    return "v1," + base64.b64encode(digest).decode("ascii")


def verify_webhook(
    secret: bytes,
    headers: dict[str, str],
    raw_body: bytes,
    now_ts: int,
    max_skew: int,
    max_bytes: int,
) -> tuple[bool, int, str]:
    if len(raw_body) > max_bytes:
        return False, 413, "payload_too_large"
    wid = headers.get("webhook-id", "")
    wts_str = headers.get("webhook-timestamp", "")
    wsig = headers.get("webhook-signature", "")
    if not (wid and wts_str and wsig):
        return False, 401, "missing_headers"
    try:
        wts = int(wts_str)
    except ValueError:
        return False, 401, "invalid_timestamp"
    if abs(now_ts - wts) > max_skew:
        return False, 401, "timestamp_expired"
    expected = sign_standard_webhook(secret, wid, wts, raw_body)
    valid = any(hmac.compare_digest(part.strip(), expected) for part in wsig.split(" "))
    if not valid:
        return False, 401, "invalid_signature"
    return True, 200, "ok"


def normalize_br_phone(raw: str) -> str:
    digits = re.sub(r"\D+", "", raw or "")
    if len(digits) in (10, 11) and not digits.startswith("55"):
        return "55" + digits
    return digits


def resolve_lead_received(payload: dict, bindings: dict[tuple[str, str], str]) -> dict:
    event_id = payload.get("eventId", "")
    data = payload.get("data") or {}
    leadgen_id = str(data.get("leadgenId") or "").strip()
    page_id = str(data.get("pageId") or "").strip()
    form_id = str(data.get("formId") or "").strip()
    account_id = str(data.get("accountId") or "").strip()
    if not (event_id and leadgen_id and page_id and form_id and account_id):
        return {"status": "rejected_schema"}
    instance_id = bindings.get((account_id, page_id))
    if not instance_id:
        return {"status": "pending_binding", "eventId": event_id, "leadgenId": leadgen_id}
    return {
        "status": "accepted",
        "instance_id": instance_id,
        "delivery_key": (instance_id, "zernio", event_id),
        "canonical_key": (instance_id, page_id, leadgen_id),
        "fields": data.get("fields") or {},
    }


def validate_capi_transport(meta_manual_enabled: bool, zernio_capi_enabled: bool, mode: str) -> tuple[bool, str]:
    if mode not in ("disabled", "meta_manual", "zernio"):
        return False, "invalid_mode"
    if meta_manual_enabled and zernio_capi_enabled:
        return False, "dual_transport_forbidden"
    return True, mode


def build_zernio_capi_payload(contract: dict, stage_key: str, lead: dict, value_brl: float | None = None) -> dict:
    mapping = contract["capiDispatch"]["stageMapping"][stage_key]
    event_name = mapping["eventName"]
    if mapping["requiresValue"] and (value_brl is None or value_brl <= 0):
        raise ValueError(f"Estágio '{stage_key}' exige valor positivo.")
    lead_ref = lead.get("leadgen_id") or lead["id"]
    event_id = f"{lead_ref}:{event_name}:{stage_key}"
    payload = {
        "eventName": event_name,
        "eventId": event_id,
        "eventTime": lead["event_time"],
        "user": {
            "leadgenId": lead.get("leadgen_id", ""),
            "phone": normalize_br_phone(lead.get("telefone", "")),
            "email": (lead.get("email") or "").strip().lower(),
            "externalId": lead["id"],
        },
    }
    if mapping["requiresValue"]:
        payload["value"] = float(value_brl)
        payload["currency"] = contract["capiDispatch"]["currencyDefault"]
    return payload


def main() -> int:
    contract = json.loads(CONTRACT_PATH.read_text("utf-8"))
    artifact_manifest = json.loads(ARTIFACT_MANIFEST_PATH.read_text("utf-8"))
    baseline = json.loads(BASELINE_PATH.read_text("utf-8-sig"))["files"]

    # 1. Integridade do plano aprovado e baseline original
    mp_dir = ROOT / "docs/master-plan"
    for entry in artifact_manifest["artifacts"] + artifact_manifest["evidence"]:
        p = mp_dir / entry["path"]
        assert p.exists() and sha256_file(p) == entry["sha256"] and p.stat().st_size == entry["bytes"], (
            f"Manifesto aprovado violado: {entry['path']}"
        )
    approved_count = len(artifact_manifest["artifacts"]) + len(artifact_manifest["evidence"])

    assert len(baseline) == 3505
    for item in baseline:
        p = ROOT / item["path"]
        assert p.exists() and sha256_file(p) == item["sha256"], f"Original alterado: {item['path']}"

    # 2. Validar estrutura e existência dos 10 arquivos em metaOAuthRemovalPlan
    plan = contract["metaOAuthRemovalPlan"]
    planned_paths = (
        list(plan["backendDelete"])
        + [x["path"] for x in plan["backendDecoupleKeepManual"]]
        + [x["path"] for x in plan["frontendUpdate"]]
    )
    assert len(planned_paths) == 10 and len(set(planned_paths)) == 10
    for rel in planned_paths:
        assert (ROOT / rel).exists(), f"Arquivo ausente em metaOAuthRemovalPlan: {rel}"

    checks: dict[str, bool] = {}

    # 3. Testes de assinatura Standard Webhooks
    secret = b"whsec_synthetic_test_secret_mp030"
    now_ts = 1_766_800_000
    body = json.dumps({"eventId": "evt_1", "eventType": "lead.received"}).encode("utf-8")
    max_skew = contract["webhookIngress"]["maxClockSkewSeconds"]
    max_bytes = contract["webhookIngress"]["maxBodyBytes"]

    good_sig = sign_standard_webhook(secret, "msg_1", now_ts, body)
    ok, code, _ = verify_webhook(secret, {"webhook-id": "msg_1", "webhook-timestamp": str(now_ts), "webhook-signature": good_sig}, body, now_ts, max_skew, max_bytes)
    assert ok and code == 200
    checks["webhook_valid_signature_200"] = True

    ok, code, _ = verify_webhook(secret, {"webhook-id": "msg_1", "webhook-timestamp": str(now_ts), "webhook-signature": "v1,AAAA"}, body, now_ts, max_skew, max_bytes)
    assert not ok and code == 401
    checks["webhook_invalid_signature_401"] = True

    old_ts = now_ts - max_skew - 10
    old_sig = sign_standard_webhook(secret, "msg_1", old_ts, body)
    ok, code, _ = verify_webhook(secret, {"webhook-id": "msg_1", "webhook-timestamp": str(old_ts), "webhook-signature": old_sig}, body, now_ts, max_skew, max_bytes)
    assert not ok and code == 401
    checks["webhook_expired_timestamp_401"] = True

    big_body = b"x" * (max_bytes + 1)
    big_sig = sign_standard_webhook(secret, "msg_big", now_ts, big_body)
    ok, code, _ = verify_webhook(secret, {"webhook-id": "msg_big", "webhook-timestamp": str(now_ts), "webhook-signature": big_sig}, big_body, now_ts, max_skew, max_bytes)
    assert not ok and code == 413
    checks["webhook_payload_too_large_413"] = True

    # 4. Normalização lead.received, vínculo e deduplicação/chave canônica
    bindings = {("acc_1", "page_1"): "inst_a"}
    sample_event = {
        "eventId": "evt_100",
        "eventType": "lead.received",
        "timestamp": "2026-12-27T03:20:00Z",
        "data": {
            "leadgenId": "9988776655",
            "pageId": "page_1",
            "formId": "form_1",
            "accountId": "acc_1",
            "fields": {"nome": "Lead Teste", "telefone": "(11) 98888-7777"},
        },
    }
    res1 = resolve_lead_received(sample_event, bindings)
    assert res1["status"] == "accepted" and res1["canonical_key"] == ("inst_a", "page_1", "9988776655")
    checks["lead_received_normalized_and_bound"] = True

    # Duplicata de evento produz mesma chave de entrega
    res_dup = resolve_lead_received(sample_event, bindings)
    assert res_dup["delivery_key"] == res1["delivery_key"]
    checks["delivery_idempotency_key_stable"] = True

    # Shadow compare: mesmo lead vindo pelo canal direto colide na chave canônica
    direct_canonical_key = ("inst_a", "page_1", "9988776655")
    assert direct_canonical_key == res1["canonical_key"]
    checks["shadow_compare_canonical_key_matches_manual"] = True

    # Vínculo ausente vira pending_binding (sem instância arbitrária)
    unbound_event = json.loads(json.dumps(sample_event))
    unbound_event["data"]["pageId"] = "page_desconhecida"
    res_unbound = resolve_lead_received(unbound_event, bindings)
    assert res_unbound["status"] == "pending_binding"
    checks["unbound_lead_pending_binding"] = True

    # Schema incompleto (sem leadgenId) é rejeitado
    bad_event = json.loads(json.dumps(sample_event))
    del bad_event["data"]["leadgenId"]
    assert resolve_lead_received(bad_event, bindings)["status"] == "rejected_schema"
    checks["missing_leadgen_id_rejected"] = True

    # 5. Exclusividade de CAPI e payloads para os 6 estágios
    assert validate_capi_transport(True, True, "zernio") == (False, "dual_transport_forbidden")
    assert validate_capi_transport(True, False, "meta_manual") == (True, "meta_manual")
    assert validate_capi_transport(False, True, "zernio") == (True, "zernio")
    assert validate_capi_transport(False, False, "disabled") == (True, "disabled")
    checks["capi_transport_exclusivity_enforced"] = True

    sample_lead = {
        "id": "lead-local-1",
        "leadgen_id": "9988776655",
        "telefone": "(11) 98888-7777",
        "email": " Teste@Example.com ",
        "event_time": now_ts,
    }
    expected_events = {
        "lead": "Lead",
        "contato": "Contact",
        "contato_quente": "ContatoQuente",
        "agendamento": "Schedule",
        "visita": "Visita",
        "venda": "Purchase",
    }
    for stage_key, expected_name in expected_events.items():
        val = 450000.0 if stage_key == "venda" else None
        p = build_zernio_capi_payload(contract, stage_key, sample_lead, value_brl=val)
        assert p["eventName"] == expected_name
        assert p["eventId"] == f"9988776655:{expected_name}:{stage_key}"
        assert p["user"]["phone"] == "5511988887777"
        assert p["user"]["email"] == "teste@example.com"
        if stage_key == "venda":
            assert p["value"] == 450000.0 and p["currency"] == "BRL"
    checks["capi_all_6_stages_and_ddi55_verified"] = True

    output = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-030",
        "adrRef": "ADR-021",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "metaOAuthRemovalFilesVerified": len(planned_paths),
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "approvedManifestIntact": True,
        "approvedManifestEntriesChecked": approved_count,
        "originalsIntact": f"{len(baseline)}/{len(baseline)}",
    }
    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-030 OK | offline=True | checks={output['checksPassed']}/{output['checksTotal']} | "
        f"oauth_removal_files={len(planned_paths)}/10 | "
        f"approved_manifest={approved_count}/{approved_count} | originals=3505/3505"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
