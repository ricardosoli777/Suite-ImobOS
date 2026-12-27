from __future__ import annotations

import importlib.util
import os
import subprocess
from pathlib import Path
from unittest.mock import call, patch

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "ofertaativa_external_backup.py"
SERVICE = ROOT / "systemd" / "ofertaativa-external-backup.service"
TIMER = ROOT / "systemd" / "ofertaativa-external-backup.timer"
PROVISIONER = ROOT / "scripts" / "provision_ofertaativa_r2.ps1"
SPEC = importlib.util.spec_from_file_location("ofertaativa_external_backup", SCRIPT)
assert SPEC and SPEC.loader
external = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(external)


def _inputs(tmp_path: Path) -> tuple[Path, Path]:
    source = tmp_path / "backups"
    managed = source / "ofertaativa-db-20260810-023000"
    managed.mkdir(parents=True)
    (managed / "metadata.json").write_text(
        '{"managed_by":"ofertaativa-backup-v1","result":"success"}', encoding="utf-8"
    )
    config = tmp_path / "rclone.conf"
    config.write_text("[ofertaativa-r2]\ntype = s3\n", encoding="utf-8")
    os.chmod(config, 0o600)
    return source, config


def test_rclone_copy_is_non_destructive_and_verified(tmp_path):
    source, config = _inputs(tmp_path)
    with patch.object(subprocess, "run") as execute:
        external.run_rclone(source, config, external.DEFAULT_REMOTE, 1800)

    assert execute.call_args_list == [
        call(
            [
                "/usr/bin/rclone", "copy", str(source), external.DEFAULT_REMOTE,
                "--immutable", "--config", str(config), "--checksum", "--transfers", "2",
            ],
            check=True,
            timeout=1800,
        ),
        call(
            [
                "/usr/bin/rclone", "check", str(source), external.DEFAULT_REMOTE,
                "--one-way", "--config", str(config), "--checksum", "--transfers", "2",
            ],
            check=True,
            timeout=1800,
        ),
    ]
    assert external.DEFAULT_REMOTE == "ofertaativa-r2:ofertaativa/ofertaativa-backups"


def test_rclone_failure_is_not_masked(tmp_path):
    source, config = _inputs(tmp_path)
    with patch.object(subprocess, "run", side_effect=subprocess.CalledProcessError(1, "rclone")):
        with pytest.raises(subprocess.CalledProcessError):
            external.run_rclone(source, config, external.DEFAULT_REMOTE, 1800)


def test_config_must_be_private(tmp_path):
    source, config = _inputs(tmp_path)
    os.chmod(config, 0o644)
    with pytest.raises(RuntimeError, match="modo 600"):
        external.validate_inputs(source, config)


def test_units_limit_scope_and_schedule():
    service = SERVICE.read_text(encoding="utf-8")
    timer = TIMER.read_text(encoding="utf-8")
    assert "ReadOnlyPaths=/root/ofertaativa-backups" in service
    assert "ReadOnlyPaths=/etc/ofertaativa/rclone.conf" in service
    assert "ReadWritePaths=/run/lock" in service
    assert "PrivateDevices=true" in service
    assert "RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6" in service
    assert "02:40:00 America/Sao_Paulo" in timer


def test_provisioner_keeps_secret_out_of_arguments_and_rolls_back():
    script = PROVISIONER.read_text(encoding="utf-8")
    assert 'Read-Host "Novo R2 Secret Access Key" -AsSecureString' in script
    assert "$encoded | & ssh -T" in script
    assert "ZeroFreeBSTR" in script
    assert "configuration=rolled_back" in script
    assert "install -o root -g root -m 600" in script
    assert "rclone lsf ofertaativa-r2:ofertaativa/ofertaativa-backups" in script
    assert 'Read-Host "Host ou IP da VPS"' in script
    assert 'Read-Host "Endpoint S3 R2 (sem o nome do bucket)"' in script
    assert "SecretAccessKey" not in script
