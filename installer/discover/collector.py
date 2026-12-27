"""Coletor somente leitura do host, Docker/Swarm, portas, DNS e relógio."""

from __future__ import annotations

import json
import os
import platform
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from .ownership import classify_resource, redact_secrets


def _read_os_release() -> dict[str, str]:
    info = {"id": platform.system().lower(), "versionId": "", "prettyName": platform.platform()}
    os_release = Path("/etc/os-release")
    if os_release.is_file():
        data: dict[str, str] = {}
        for line in os_release.read_text(encoding="utf-8", errors="ignore").splitlines():
            if "=" in line:
                k, v = line.split("=", 1)
                data[k.strip()] = v.strip().strip('"')
        info["id"] = data.get("ID", info["id"]).lower()
        info["versionId"] = data.get("VERSION_ID", "")
        info["prettyName"] = data.get("PRETTY_NAME", info["prettyName"])
    info["arch"] = platform.machine().lower()
    return info


def _read_ram_gib() -> float:
    meminfo = Path("/proc/meminfo")
    if meminfo.is_file():
        for line in meminfo.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith("MemTotal:"):
                kb = int(line.split()[1])
                return round(kb / (1024 * 1024), 2)
    return 0.0


def _run_readonly(cmd: list[str]) -> tuple[int, str, str]:
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
        return proc.returncode, proc.stdout, proc.stderr
    except FileNotFoundError:
        return 127, "", "command_not_found"
    except subprocess.TimeoutExpired:
        return 124, "", "timeout"


def _probe_docker_live() -> tuple[dict[str, Any], list[dict], list[dict], list[dict]]:
    if not shutil.which("docker"):
        return (
            {"installed": False, "accessible": False, "version": None, "swarmState": "unknown", "error": "docker_not_installed"},
            [],
            [],
            [],
        )
    rc, out, err = _run_readonly(["docker", "info", "--format", "{{json .}}"])
    if rc != 0:
        msg = (err or out).strip()
        return (
            {"installed": True, "accessible": False, "version": None, "swarmState": "unknown", "error": msg[:200] or "docker_error"},
            [],
            [],
            [],
        )
    info = json.loads(out)
    swarm_state = str(info.get("Swarm", {}).get("LocalNodeState", "unknown")).lower()
    if swarm_state not in {"active", "inactive", "pending"}:
        swarm_state = "unknown"
    docker_meta = {
        "installed": True,
        "accessible": True,
        "version": str(info.get("ServerVersion", "")),
        "swarmState": swarm_state,
        "error": None,
    }

    services: list[dict] = []
    if swarm_state == "active":
        rc_s, out_s, _ = _run_readonly(["docker", "service", "ls", "--format", "{{json .}}"])
        if rc_s == 0:
            for line in out_s.splitlines():
                if line.strip():
                    s = json.loads(line)
                    services.append({"name": s.get("Name", ""), "labels": {}})

    networks: list[dict] = []
    rc_n, out_n, _ = _run_readonly(["docker", "network", "ls", "--format", "{{json .}}"])
    if rc_n == 0:
        for line in out_n.splitlines():
            if line.strip():
                n = json.loads(line)
                networks.append({"name": n.get("Name", ""), "labels": {}})

    volumes: list[dict] = []
    rc_v, out_v, _ = _run_readonly(["docker", "volume", "ls", "--format", "{{json .}}"])
    if rc_v == 0:
        for line in out_v.splitlines():
            if line.strip():
                v = json.loads(line)
                volumes.append({"name": v.get("Name", ""), "labels": {}})

    return docker_meta, services, networks, volumes


def _probe_ports_live() -> list[dict[str, Any]]:
    ports: list[dict[str, Any]] = []
    if not shutil.which("ss"):
        return ports
    rc, out, _ = _run_readonly(["ss", "-tuln"])
    if rc != 0:
        return ports
    seen: set[tuple[int, str]] = set()
    for line in out.splitlines()[1:]:
        parts = line.split()
        if len(parts) < 5:
            continue
        proto = parts[0].lower()
        m = re.search(r":(\d+)$", parts[4])
        if not m:
            continue
        port = int(m.group(1))
        if port in (80, 443) and (port, proto) not in seen:
            seen.add((port, proto))
            ports.append({"port": port, "protocol": proto, "owner": "unknown", "labels": {}})
    return ports


def _annotate_ownership(snapshot: dict[str, Any], root_domain: str) -> dict[str, Any]:
    for bucket in ("services", "networks", "volumes"):
        enriched = []
        for item in snapshot.get(bucket, []):
            entry = dict(item)
            entry["ownership"] = classify_resource(
                str(entry.get("name", "")),
                entry.get("labels") or {},
                expected_domain=root_domain,
            )
            enriched.append(entry)
        snapshot[bucket] = enriched

    enriched_ports = []
    for p in snapshot.get("portsInUse", []):
        entry = dict(p)
        if "ownership" not in entry or not entry["ownership"]:
            entry["ownership"] = classify_resource(
                str(entry.get("owner", "")),
                entry.get("labels") or {},
                expected_domain=root_domain,
            )
        enriched_ports.append(entry)
    snapshot["portsInUse"] = enriched_ports
    return snapshot


def collect_snapshot(
    probe: dict[str, Any] | None = None,
    root_domain: str = "imobos.win",
) -> dict[str, Any]:
    """Coleta snapshot somente leitura (live em Linux ou determinístico via fixture/probe)."""
    if probe is not None:
        raw: dict[str, Any] = {
            "schemaVersion": "1.0.0",
            "readOnly": True,
            "mode": "fixture",
            "rootDomain": probe.get("rootDomain", root_domain),
            "os": dict(probe.get("os", {})),
            "resources": dict(probe.get("resources", {})),
            "docker": dict(probe.get("docker", {})),
            "portsInUse": list(probe.get("portsInUse", [])),
            "services": list(probe.get("services", [])),
            "networks": list(probe.get("networks", [])),
            "volumes": list(probe.get("volumes", [])),
            "dns": dict(probe.get("dns", {"records": []})),
            "clock": dict(probe.get("clock", {"ntpSynced": False, "clockSkewSeconds": 999})),
        }
    else:
        disk = shutil.disk_usage("/")
        docker_meta, services, networks, volumes = _probe_docker_live()
        raw = {
            "schemaVersion": "1.0.0",
            "readOnly": True,
            "mode": "live",
            "rootDomain": root_domain,
            "os": _read_os_release(),
            "resources": {
                "vcpus": os.cpu_count() or 0,
                "ramGiB": _read_ram_gib(),
                "diskFreeGiB": round(disk.free / (1024**3), 2),
                "diskTotalGiB": round(disk.total / (1024**3), 2),
            },
            "docker": docker_meta,
            "portsInUse": _probe_ports_live(),
            "services": services,
            "networks": networks,
            "volumes": volumes,
            "dns": {"records": [], "preservedNonWebTypes": []},
            "clock": {"ntpSynced": False, "clockSkewSeconds": 0},
        }

    annotated = _annotate_ownership(raw, raw["rootDomain"])
    return redact_secrets(annotated)
