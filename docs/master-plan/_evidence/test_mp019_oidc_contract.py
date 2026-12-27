#!/usr/bin/env python3
"""Suíte offline de validação do contrato OIDC v1 e modelo de ameaças (MP-019)."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[3]
MP_DIR = ROOT / "docs" / "master-plan"
CONTRACT_PATH = ROOT / "infrastructure" / "contracts" / "oidc-identity-v1.json"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def simulate_oidc_callback(
    *,
    contract: dict,
    client_id: str,
    redirect_uri: str,
    expected_state: str,
    received_state: str,
    used_nonces: set[str],
    token_claims: dict,
    token_header: dict,
    jwks_available: bool,
    local_bindings: dict[tuple[str, str], dict],
    requested_resource: dict | None = None,
    cookie_domain: str | None = None,
    token_location: str = "http_only_cookie",
    now_ts: int = 1_767_000_000,
) -> tuple[int, str]:
    """Validador de referência das regras de segurança MP-019 (fail-closed)."""
    clients = {c["clientId"]: c for c in contract["clients"]}
    client = clients.get(client_id)
    if not client:
        return 400, "unknown_client"

    expected_redirect = client["redirectUri"].replace("<suite-domain>", "imobos.example")
    if "*" in redirect_uri or redirect_uri != expected_redirect:
        return 400, "invalid_redirect_uri"

    if not hmac.compare_digest(expected_state, received_state):
        return 401, "csrf_state_mismatch"

    if cookie_domain:
        return 400, "cross_subdomain_cookie_forbidden"

    if token_location in contract["sessionPolicy"]["forbiddenTokenLocations"]:
        return 400, "forbidden_token_location"

    jwks_cfg = contract["sessionPolicy"]["jwks"]
    alg = token_header.get("alg", "")
    if alg == "none" or alg not in jwks_cfg["allowedAlgorithms"]:
        return 401, "invalid_jwt_algorithm"

    if not jwks_available and jwks_cfg["failClosedOnDiscoveryOrJwksError"]:
        return 401, "jwks_unavailable_fail_closed"

    nonce = token_claims.get("nonce", "")
    if not nonce or nonce in used_nonces:
        return 401, "nonce_replay_detected"

    issuer = contract["idp"]["issuerPattern"].replace("<suite-domain>", "imobos.example")
    if token_claims.get("iss") != issuer:
        return 401, "invalid_issuer"
    if token_claims.get("aud") != client_id:
        return 401, "invalid_audience"
    if int(token_claims.get("exp", 0)) <= now_ts:
        return 401, "token_expired"

    used_nonces.add(nonce)

    # Binding estrito por (iss, sub); nunca por e-mail!
    key = (token_claims["iss"], token_claims["sub"])
    binding = local_bindings.get(key)
    if not binding:
        return 403, "unlinked_identity_denied"

    if not binding.get("active", False):
        return 403, "local_account_disabled"

    # Regras específicas por recurso/perfil (grupos do IdP nunca concedem privilégio local)
    if requested_resource:
        res_type = requested_resource.get("type")
        res_id = requested_resource.get("id")
        if res_type == "oa_superadmin" and binding.get("role") != "superadmin":
            return 403, "idp_role_cannot_promote_superadmin"
        if res_type == "klead_instance" and res_id not in binding.get("allowed_instances", set()):
            return 403, "instance_access_denied"
        if res_type == "dmflow_workspace" and res_id not in binding.get("workspaces", set()):
            return 403, "workspace_access_denied"

    return 200, "ok"


def main() -> int:
    contract = json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))
    checks: dict[str, bool] = {}

    issuer = "https://auth.imobos.example/realms/imobos"
    now = 1_767_000_000

    # 1. Schema do contrato válido
    expected_clients = {
        "imobos-core",
        "imobos-klead",
        "imobos-dmflow",
        "imobos-oa",
        "imobos-ads",
        "imobos-studio",
    }
    actual_clients = {c["clientId"] for c in contract["clients"]}
    checks["contract_schema_and_6_clients"] = (
        contract["idp"]["product"] == "Keycloak"
        and contract["idp"]["version"] == "26.8.4"
        and contract["idp"]["realm"] == "imobos"
        and contract["idp"]["startDevProhibited"] is True
        and contract["idp"]["dedicatedDatabase"] == "identity"
        and actual_clients == expected_clients
        and all(
            c["grantType"] == "authorization_code"
            and c["pkceMethod"] == "S256"
            and c["clientAuth"] == "confidential"
            and c["wildcardsProhibited"] is True
            for c in contract["clients"]
        )
    )

    # 2. Callbacks HTTPS exatos sem curingas
    callbacks_ok = True
    for c in contract["clients"]:
        for field in ("redirectUri", "postLogoutRedirectUri", "backchannelLogoutUri"):
            raw = c[field]
            if "*" in raw:
                callbacks_ok = False
            parsed = urlparse(raw.replace("<suite-domain>", "imobos.example"))
            if parsed.scheme != "https" or not parsed.netloc.endswith("imobos.example"):
                callbacks_ok = False
    checks["exact_https_callbacks_no_wildcards"] = callbacks_ok

    # 3. Login válido com vínculo (iss, sub) e cookie host-only
    bindings = {
        (issuer, "sub-klead-1"): {
            "active": True,
            "role": "admin",
            "allowed_instances": {"inst-alpha"},
            "workspaces": {"ws-1"},
        },
        (issuer, "sub-oa-agent"): {
            "active": True,
            "role": "atendente",
            "allowed_instances": set(),
            "workspaces": set(),
        },
        (issuer, "sub-disabled"): {
            "active": False,
            "role": "admin",
            "allowed_instances": {"inst-alpha"},
            "workspaces": {"ws-1"},
        },
    }
    base_claims = {
        "iss": issuer,
        "sub": "sub-klead-1",
        "aud": "imobos-klead",
        "exp": now + 300,
        "nonce": "nonce-001",
        "email": "admin@imobos.example",
        "email_verified": True,
    }
    st, msg = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="state-abc",
        received_state="state-abc",
        used_nonces=set(),
        token_claims=base_claims,
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        requested_resource={"type": "klead_instance", "id": "inst-alpha"},
        now_ts=now,
    )
    checks["valid_login_with_binding_and_host_only_cookie"] = st == 200 and msg == "ok"

    # 4. Identidade desconhecida negada (deny-by-default)
    st, msg = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="state-abc",
        received_state="state-abc",
        used_nonces=set(),
        token_claims={**base_claims, "sub": "sub-unknown", "nonce": "n2"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["unknown_identity_denied_by_default"] = st == 403 and msg == "unlinked_identity_denied"

    # 5. Account takeover por e-mail não verificado ou coincidência de e-mail negado
    st1, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="state-abc",
        received_state="state-abc",
        used_nonces=set(),
        token_claims={
            **base_claims,
            "sub": "sub-attacker",
            "email": "admin@imobos.example",
            "email_verified": False,
            "nonce": "n3",
        },
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["email_takeover_denied"] = (
        st1 == 403 and contract["bindingPolicy"]["autoLinkByEmailProhibited"] is True
    )

    # 6. Conta local desativada negada
    st, msg = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="state-abc",
        received_state="state-abc",
        used_nonces=set(),
        token_claims={**base_claims, "sub": "sub-disabled", "nonce": "n4"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["disabled_local_account_denied"] = st == 403 and msg == "local_account_disabled"

    # 7. Escalonamento por grupo/role do IdP bloqueado (OA superadmin, KLEAD instance, DMFlow workspace)
    st_oa, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-oa",
        redirect_uri="https://oferta.imobos.example/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "sub": "sub-oa-agent", "aud": "imobos-oa", "realm_roles": ["superadmin"], "nonce": "n5"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        requested_resource={"type": "oa_superadmin"},
        now_ts=now,
    )
    st_kl, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "realm_roles": ["superadmin"], "nonce": "n6"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        requested_resource={"type": "klead_instance", "id": "inst-other"},
        now_ts=now,
    )
    st_dm, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-dmflow",
        redirect_uri="https://dmflow.imobos.example/api/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "aud": "imobos-dmflow", "realm_roles": ["OWNER"], "nonce": "n7"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        requested_resource={"type": "dmflow_workspace", "id": "ws-other"},
        now_ts=now,
    )
    checks["idp_role_escalation_blocked"] = (
        st_oa == 403 and st_kl == 403 and st_dm == 403
        and contract["bindingPolicy"]["idpGroupsGrantSuperadmin"] is False
    )

    # 8. CSRF (state) e replay de nonce rejeitados
    used_nonces: set[str] = set()
    st_csrf, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="expected",
        received_state="forged",
        used_nonces=used_nonces,
        token_claims={**base_claims, "nonce": "nonce-replay"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    st_first, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="ok",
        received_state="ok",
        used_nonces=used_nonces,
        token_claims={**base_claims, "nonce": "nonce-replay"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    st_replay, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="ok",
        received_state="ok",
        used_nonces=used_nonces,
        token_claims={**base_claims, "nonce": "nonce-replay"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["csrf_state_and_nonce_replay_rejected"] = st_csrf == 401 and st_first == 200 and st_replay == 401

    # 9. Redirect URI curinga ou fora da lista rejeitado
    st_wild, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://*.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims=base_claims,
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    st_evil, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://evil.example/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims=base_claims,
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["wildcard_and_unknown_redirect_rejected"] = st_wild == 400 and st_evil == 400

    # 10. Cookie cross-subdomain e token em URL/localStorage bloqueados
    st_cookie, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "nonce": "n10a"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        cookie_domain=".suite",
        now_ts=now,
    )
    st_url, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "nonce": "n10b"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        token_location="url_query",
        now_ts=now,
    )
    st_ls, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "nonce": "n10c"},
        token_header={"alg": "RS256"},
        jwks_available=True,
        local_bindings=bindings,
        token_location="localStorage",
        now_ts=now,
    )
    checks["cross_subdomain_cookie_and_token_leak_blocked"] = (
        st_cookie == 400 and st_url == 400 and st_ls == 400
        and contract["sessionPolicy"]["cookies"]["hostOnly"] is True
        and contract["sessionPolicy"]["cookies"]["domainAttributeProhibited"] is True
    )

    # 11. alg=none e JWKS indisponível (fail-closed)
    st_none, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "nonce": "n11a"},
        token_header={"alg": "none"},
        jwks_available=True,
        local_bindings=bindings,
        now_ts=now,
    )
    st_jwks, _ = simulate_oidc_callback(
        contract=contract,
        client_id="imobos-klead",
        redirect_uri="https://crm.imobos.example/api/proxy/auth/oidc/callback",
        expected_state="s",
        received_state="s",
        used_nonces=set(),
        token_claims={**base_claims, "nonce": "n11b"},
        token_header={"alg": "RS256"},
        jwks_available=False,
        local_bindings=bindings,
        now_ts=now,
    )
    checks["alg_none_and_jwks_failure_fail_closed"] = st_none == 401 and st_jwks == 401

    # 12. Política de sessão, revogação e backchannel logout
    sp = contract["sessionPolicy"]
    checks["session_ttl_and_revocation_policy"] = (
        sp["accessTokenTtlSeconds"] == 300
        and sp["localIdleTimeoutSeconds"] == 1800
        and sp["localAbsoluteTimeoutSeconds"] == 28800
        and sp["privilegedRevalidationMaxSeconds"] == 300
        and sp["revocationMaxDelaySeconds"] == 300
        and sp["logout"]["revokeLocalSessionImmediately"] is True
        and sp["logout"]["supportBackchannelLogout"] is True
        and sp["offlineRefreshIndefiniteProhibited"] is True
    )

    # 13. Matriz de indisponibilidade, Gmail magic-link (GET scanner) e lacuna MP-086
    av = contract["availabilityMatrix"]
    gm = contract["gmailMagicLinkPolicy"]
    checks["availability_matrix_gmail_and_mp086_gap"] = (
        av["core_down"]["directModuleAccess"] is True
        and av["idp_down"]["newLoginsAllowed"] is False
        and av["idp_down"]["bypassAllowed"] is False
        and av["module_down"]["otherModulesAffected"] is False
        and av["emergency_recovery"]["publicPermanentBypassAllowed"] is False
        and gm["link"]["ttlSeconds"] == 900
        and gm["link"]["singleUse"] is True
        and gm["link"]["requireExplicitPostConfirmation"] is True
        and gm["link"]["scannerGetPreConsumeProhibited"] is True
        and gm["blockingGapRef"] == "MP-086"
        and gm["candidateExtension"]["releaseBlockedUntilMp086"] is True
        and gm["rejectedAutomaticAlternative"]["autoSelectAllowed"] is False
        and len(contract["threatModel"]) >= 10
    )

    # 14. Arquivos-fonte auditados + 3.505 originais + 17 artefatos congelados
    sources_ok = all(
        (ROOT / src).is_file()
        for c in contract["clients"]
        for src in c["localAuthSources"]
    )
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
    checks["audited_sources_originals_and_manifest_intact"] = (
        sources_ok and orig_ok == 3505 and man_ok == 17 and man_total == 17
    )

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-019",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "offline": True,
        "contractFile": "infrastructure/contracts/oidc-identity-v1.json",
        "contractSha256": sha256_file(CONTRACT_PATH),
        "clientsCount": len(contract["clients"]),
        "threatModelCount": len(contract["threatModel"]),
        "sourcesAllPresent": sources_ok,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
    }
    out_path = MP_DIR / "_evidence/mp-019-verification.json"
    out_path.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-019 | offline=True | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| clients={result['clientsCount']} | threats={result['threatModelCount']} "
        f"| sources_ok={sources_ok} | originals={result['originalsIntact']} | manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
