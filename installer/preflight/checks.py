"""Checagens determinísticas e somente leitura de pré-instalação (MP-069)."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from installer.discover.ownership import redact_secrets

EXPECTED_DNS_LABELS = ("@", "auth", "studio", "ads", "dmflow", "crm", "oferta")
PRESERVED_NON_WEB_TYPES = {"MX", "TXT", "CAA", "NS"}
MIN_VCPUS = 8
MIN_RAM_GIB = 16.0
MIN_DISK_FREE_GIB = 160.0
MIN_DOCKER_MAJOR = 28
MAX_CLOCK_SKEW_SECONDS = 30.0
DEFAULT_MANIFEST_PATH = Path(__file__).resolve().parents[2] / "infrastructure" / "releases" / "manifest.json"


def _add_check(
    checks: list[dict[str, Any]],
    *,
    code: str,
    category: str,
    severity: str,
    passed: bool,
    message: str,
) -> None:
    checks.append(
        {
            "code": code,
            "category": category,
            "severity": severity,
            "passed": passed,
            "message": message,
        }
    )


def _parse_major_version(ver: str | None) -> int | None:
    if not ver:
        return None
    m = re.match(r"^\s*(\d+)", str(ver))
    return int(m.group(1)) if m else None


def _check_manifest(manifest_path: Path) -> tuple[bool, str]:
    if not manifest_path.is_file():
        return False, f"Manifesto não encontrado em {manifest_path}."
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    if data.get("zeroLatestPolicy") is not True:
        return False, "Política zeroLatestPolicy não está ativa no manifesto."

    images = list(data.get("thirdPartyImages", [])) + list(data.get("baseImages", []))
    if not images:
        return False, "Manifesto não contém imagens oficiais registradas."

    for img in images:
        tag = str(img.get("tag") or "")
        pinned = str(img.get("pinnedRef") or "")
        digest = str(img.get("indexDigest") or "")
        plats = img.get("platformDigests") or {}
        if tag.lower() == "latest" or ":latest" in pinned.lower():
            return False, f"Tag mutável ':latest' detectada na imagem '{img.get('id')}'."
        if not digest.startswith("sha256:") or len(digest) != 71:
            return False, f"Digest inválido na imagem '{img.get('id')}'."
        if "linux/amd64" not in plats:
            return False, f"Imagem '{img.get('id')}' sem cobertura linux/amd64."
    return True, f"Manifesto MP-007 válido: {len(images)} imagens oficiais com digest fixado e zero ':latest'."


def _normalize_dns_label(name: str, root_domain: str) -> str:
    clean = (name or "").strip().lower().rstrip(".")
    root = root_domain.strip().lower().rstrip(".")
    if clean in ("@", "", root):
        return "@"
    suffix = f".{root}"
    if clean.endswith(suffix):
        return clean[: -len(suffix)] or "@"
    return clean


def run_preflight(
    snapshot: dict[str, Any],
    *,
    root_domain: str | None = None,
    target_ipv4: str | None = None,
    manifest_path: Path | None = None,
) -> dict[str, Any]:
    """Executa todas as verificações somente leitura sobre um snapshot descoberto."""
    safe_snapshot = redact_secrets(snapshot)
    domain = (root_domain or safe_snapshot.get("rootDomain") or "imobos.win").strip().lower()
    canonical_snap = json.dumps(safe_snapshot, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    snapshot_hash = hashlib.sha256(canonical_snap.encode("utf-8")).hexdigest()

    checks: list[dict[str, Any]] = []

    # 1. OS e arquitetura (Ubuntu 24.04 amd64)
    os_info = safe_snapshot.get("os") or {}
    os_id = str(os_info.get("id") or "").lower()
    os_ver = str(os_info.get("versionId") or "")
    arch = str(os_info.get("arch") or "").lower()

    if os_id == "ubuntu" and os_ver.startswith("24.04"):
        _add_check(checks, code="OS_OK", category="platform", severity="info", passed=True, message=f"Sistema operacional homologado: Ubuntu {os_ver}.")
    else:
        _add_check(checks, code="UNSUPPORTED_OS", category="platform", severity="error", passed=False, message=f"Sistema operacional não homologado ({os_id} {os_ver}); esperado Ubuntu 24.04 LTS.")

    if arch in {"amd64", "x86_64"}:
        _add_check(checks, code="ARCH_OK", category="platform", severity="info", passed=True, message=f"Arquitetura homologada: {arch}.")
    else:
        _add_check(checks, code="UNSUPPORTED_ARCH", category="platform", severity="error", passed=False, message=f"Arquitetura não homologada ({arch}); esperado amd64/x86_64.")

    # 2. Recursos mínimos (8 vCPU / 16 GiB RAM / 160 GiB SSD livre)
    res = safe_snapshot.get("resources") or {}
    vcpus = int(res.get("vcpus") or 0)
    ram = float(res.get("ramGiB") or 0.0)
    disk = float(res.get("diskFreeGiB") or 0.0)

    if vcpus >= MIN_VCPUS:
        _add_check(checks, code="CPU_OK", category="resources", severity="info", passed=True, message=f"CPU suficiente: {vcpus} vCPUs (mínimo {MIN_VCPUS}).")
    else:
        _add_check(checks, code="INSUFFICIENT_CPU", category="resources", severity="error", passed=False, message=f"CPU insuficiente: {vcpus} vCPUs (mínimo {MIN_VCPUS}).")

    if ram >= MIN_RAM_GIB:
        _add_check(checks, code="RAM_OK", category="resources", severity="info", passed=True, message=f"Memória suficiente: {ram:.1f} GiB (mínimo {MIN_RAM_GIB:.0f} GiB).")
    else:
        _add_check(checks, code="INSUFFICIENT_RAM", category="resources", severity="error", passed=False, message=f"Memória insuficiente: {ram:.1f} GiB (mínimo {MIN_RAM_GIB:.0f} GiB).")

    if disk >= MIN_DISK_FREE_GIB:
        _add_check(checks, code="DISK_OK", category="resources", severity="info", passed=True, message=f"Disco livre suficiente: {disk:.1f} GiB (mínimo {MIN_DISK_FREE_GIB:.0f} GiB).")
    else:
        _add_check(checks, code="INSUFFICIENT_DISK", category="resources", severity="error", passed=False, message=f"Disco livre insuficiente: {disk:.1f} GiB (mínimo {MIN_DISK_FREE_GIB:.0f} GiB).")

    # 3. Docker Engine e Swarm
    docker = safe_snapshot.get("docker") or {}
    if not docker.get("installed"):
        _add_check(checks, code="DOCKER_NOT_INSTALLED", category="docker", severity="error", passed=False, message="Docker Engine não está instalado no host.")
    elif not docker.get("accessible"):
        _add_check(checks, code="DOCKER_PERMISSION_DENIED", category="docker", severity="error", passed=False, message=f"Sem permissão ou acesso ao daemon Docker ({docker.get('error') or 'erro'}).")
    else:
        major = _parse_major_version(docker.get("version"))
        if major is not None and major >= MIN_DOCKER_MAJOR:
            _add_check(checks, code="DOCKER_VERSION_OK", category="docker", severity="info", passed=True, message=f"Docker Engine compatível: {docker.get('version')} (>= {MIN_DOCKER_MAJOR}.0.0).")
        else:
            _add_check(checks, code="DOCKER_VERSION_TOO_OLD", category="docker", severity="error", passed=False, message=f"Docker Engine antigo: {docker.get('version')} (mínimo {MIN_DOCKER_MAJOR}.0.0).")

        swarm_state = str(docker.get("swarmState") or "unknown").lower()
        if swarm_state == "active":
            _add_check(checks, code="SWARM_ACTIVE", category="docker", severity="info", passed=True, message="Docker Swarm ativo no nó.")
        else:
            _add_check(checks, code="SWARM_INACTIVE", category="docker", severity="warn", passed=True, message=f"Docker Swarm está '{swarm_state}'; será inicializado apenas na fase autorizada de plataforma.")

    # 4. Propriedade dos recursos (services, networks, volumes)
    ownership_summary = {"imobos_owned": 0, "ambiguous": 0, "foreign": 0}
    ambiguous_names: list[str] = []
    foreign_names: list[str] = []
    for bucket in ("services", "networks", "volumes"):
        for item in safe_snapshot.get(bucket, []):
            own = str(item.get("ownership") or "foreign")
            if own in ownership_summary:
                ownership_summary[own] += 1
            if own == "ambiguous":
                ambiguous_names.append(f"{bucket}:{item.get('name')}")
            elif own == "foreign":
                foreign_names.append(f"{bucket}:{item.get('name')}")

    if ambiguous_names:
        _add_check(checks, code="AMBIGUOUS_OWNERSHIP", category="ownership", severity="error", passed=False, message=f"Propriedade ambígua detectada ({', '.join(sorted(ambiguous_names))}); adoção automática bloqueada.")
    else:
        _add_check(checks, code="OWNERSHIP_CLEAR", category="ownership", severity="info", passed=True, message=f"Propriedade sem ambiguidades ({ownership_summary['imobos_owned']} imobOS, {ownership_summary['foreign']} alheios preservados).")

    if foreign_names:
        _add_check(checks, code="FOREIGN_RESOURCES_PRESERVED", category="ownership", severity="warn", passed=True, message=f"Recursos alheios detectados e preservados sem alteração: {', '.join(sorted(foreign_names))}.")

    # 5. Portas 80/443
    foreign_ports: list[str] = []
    for p in safe_snapshot.get("portsInUse", []):
        port = int(p.get("port") or 0)
        if port in (80, 443) and str(p.get("ownership") or "foreign") != "imobos_owned":
            foreign_ports.append(f"{port}/{p.get('protocol', 'tcp')}")
    if foreign_ports:
        _add_check(checks, code="PORT_CONFLICT_FOREIGN", category="network", severity="error", passed=False, message=f"Conflito em portas de entrada ocupadas por terceiros: {', '.join(sorted(set(foreign_ports)))}.")
    else:
        _add_check(checks, code="PORTS_OK", category="network", severity="info", passed=True, message="Portas 80/443 livres ou pertencentes ao imobOS.")

    # 6. DNS (7 hosts de imobos.win + preservação de MX/TXT/CAA/NS)
    dns_records = list((safe_snapshot.get("dns") or {}).get("records", []))
    by_label: dict[str, list[dict[str, Any]]] = {}
    preserved_dns: list[dict[str, Any]] = []
    for rec in dns_records:
        rtype = str(rec.get("type") or "").upper()
        label = _normalize_dns_label(str(rec.get("name") or ""), domain)
        if rtype in PRESERVED_NON_WEB_TYPES:
            preserved_dns.append({"name": label, "type": rtype, "value": str(rec.get("value") or "")})
            continue
        by_label.setdefault(label, []).append({**rec, "type": rtype})

    dns_errors = 0
    for label in EXPECTED_DNS_LABELS:
        recs = by_label.get(label, [])
        types = {r["type"] for r in recs}
        if "CNAME" in types and ("A" in types or "AAAA" in types):
            dns_errors += 1
            _add_check(checks, code="DNS_CNAME_CONFLICT", category="dns", severity="error", passed=False, message=f"Conflito DNS em '{label}' ({domain}): CNAME não pode coexistir com A/AAAA.")
            continue
        if "CNAME" in types and target_ipv4:
            dns_errors += 1
            _add_check(checks, code="DNS_CNAME_CONFLICT", category="dns", severity="error", passed=False, message=f"Conflito DNS em '{label}' ({domain}): esperado registro A para {target_ipv4}, encontrado CNAME.")
            continue
        if target_ipv4:
            a_vals = [str(r.get("value") or "") for r in recs if r["type"] == "A"]
            if a_vals and target_ipv4 not in a_vals:
                dns_errors += 1
                _add_check(checks, code="DNS_IP_MISMATCH", category="dns", severity="error", passed=False, message=f"Divergência DNS em '{label}' ({domain}): aponta para {', '.join(a_vals)}, esperado {target_ipv4}.")
            elif not a_vals:
                _add_check(checks, code="DNS_RECORD_MISSING", category="dns", severity="warn", passed=True, message=f"Registro A ausente para '{label}' ({domain}); pendente criação autorizada no provedor DNS.")
        for r in recs:
            if r.get("proxied") is True:
                _add_check(checks, code="DNS_PROXY_WARN", category="dns", severity="warn", passed=True, message=f"Proxy HTTP ativo em '{label}' ({domain}); usar 'DNS only' para TLS direto/Traefik e tráfego SIP/UDP.")

    if dns_errors == 0:
        _add_check(checks, code="DNS_NO_CONFLICTS", category="dns", severity="info", passed=True, message=f"Sem conflitos bloqueantes de DNS para {domain} ({len(preserved_dns)} registros MX/TXT/CAA/NS preservados).")

    # 7. Manifesto MP-007
    m_ok, m_msg = _check_manifest(manifest_path or DEFAULT_MANIFEST_PATH)
    _add_check(checks, code="MANIFEST_OK" if m_ok else "MANIFEST_INVALID", category="manifest", severity="info" if m_ok else "error", passed=m_ok, message=m_msg)

    # 8. Relógio / NTP
    clock = safe_snapshot.get("clock") or {}
    ntp_synced = bool(clock.get("ntpSynced", False))
    skew = float(clock.get("clockSkewSeconds") if clock.get("clockSkewSeconds") is not None else 999.0)
    if ntp_synced and skew <= MAX_CLOCK_SKEW_SECONDS:
        _add_check(checks, code="CLOCK_OK", category="clock", severity="info", passed=True, message=f"Relógio sincronizado via NTP (desvio {skew:.1f}s <= {MAX_CLOCK_SKEW_SECONDS:.0f}s).")
    else:
        _add_check(checks, code="CLOCK_SKEW_EXCEEDED", category="clock", severity="error", passed=False, message=f"Relógio não sincronizado ou desvio excessivo (ntpSynced={ntp_synced}, desvio={skew:.1f}s > {MAX_CLOCK_SKEW_SECONDS:.0f}s).")

    has_error = any(not c["passed"] and c["severity"] == "error" for c in checks)
    has_warn = any(c["severity"] == "warn" for c in checks)
    status = "fail" if has_error else ("warn" if has_warn else "pass")

    return {
        "schemaVersion": "1.0.0",
        "taskId": "MP-069",
        "status": status,
        "readOnly": True,
        "mutatedHost": False,
        "rootDomain": domain,
        "targetIpv4": target_ipv4,
        "snapshotHash": snapshot_hash,
        "ownershipSummary": ownership_summary,
        "preservedForeignRecords": preserved_dns,
        "checks": checks,
    }
