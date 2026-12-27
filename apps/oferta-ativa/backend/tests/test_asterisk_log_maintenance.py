from __future__ import annotations

import datetime as dt
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import asterisk_log_maintenance as logs


class FakeRunner:
    def __init__(self, size: int, listings: list[str] | None = None):
        self.size = size
        self.listings = list(listings or [])
        self.calls: list[tuple[str, ...]] = []

    def host(self, *args: str) -> str:
        self.calls.append(args)
        return "container-1"

    def container(self, container_id: str, *args: str) -> str:
        assert container_id == "container-1"
        self.calls.append(args)
        if args[:3] == ("stat", "-c", "%s"):
            return str(self.size)
        if args and args[0] == "find":
            return self.listings.pop(0)
        return ""


def test_retention_accepts_only_managed_exact_names():
    names = [
        "messages.log",
        "messages.log.0.gz",
        "ofertaativa-messages.log-20260811T010000Z.gz",
        "ofertaativa-messages.log-20260811T020000Z.gz",
        "ofertaativa-messages.log-20260811T030000Z.gz",
        "../messages.log-20260811T040000Z.gz",
        "ofertaativa-queue_log-20260811T030000Z.gz",
    ]
    assert logs.managed_archives(names, "messages.log") == [
        "ofertaativa-messages.log-20260811T030000Z.gz",
        "ofertaativa-messages.log-20260811T020000Z.gz",
        "ofertaativa-messages.log-20260811T010000Z.gz",
    ]
    assert logs.archives_to_remove(names, "messages.log", 2) == [
        "ofertaativa-messages.log-20260811T010000Z.gz"
    ]
    assert logs.numbered_archives(["queue_log.0", "queue_log.1", "queue_log.1.gz"], "queue_log") == {
        "queue_log.0", "queue_log.1"
    }


def test_below_threshold_never_rotates():
    runner = FakeRunner(size=99 * 1024 * 1024)
    result = logs.maintain_logs(runner, execute=True)
    assert result["status"] == "below_threshold"
    assert not any(call[:3] == ("asterisk", "-rx", "logger rotate") for call in runner.calls)


def test_dry_run_never_rotates_even_above_threshold():
    runner = FakeRunner(size=101 * 1024 * 1024)
    result = logs.maintain_logs(runner, execute=False)
    assert result["status"] == "dry_run"
    assert result["active_size_bytes"] == 101 * 1024 * 1024
    assert not any(call[:3] == ("asterisk", "-rx", "logger rotate") for call in runner.calls)


def test_execute_detects_new_suffix_compresses_and_prunes_only_managed():
    before = "\n".join(["messages.log", "messages.log.0.gz", "queue_log.0"])
    after_rotation = "\n".join([
        "messages.log", "messages.log.0", "messages.log.0.gz",
        "queue_log", "queue_log.0", "queue_log.1",
    ])
    after_compression = "\n".join([
        "messages.log",
        "messages.log.0.gz",
        "ofertaativa-messages.log-20260811T010000Z.gz",
        "ofertaativa-messages.log-20260811T020000Z.gz",
        "ofertaativa-messages.log-20260811T030000Z.gz",
        "ofertaativa-queue_log-20260811T010000Z.gz",
        "ofertaativa-queue_log-20260811T020000Z.gz",
        "ofertaativa-queue_log-20260811T030000Z.gz",
    ])
    runner = FakeRunner(
        size=101 * 1024 * 1024,
        listings=[before, after_rotation, after_compression],
    )
    result = logs.maintain_logs(
        runner,
        keep=1,
        execute=True,
        now=dt.datetime(2026, 8, 11, 3, 0, tzinfo=dt.timezone.utc),
    )
    assert result["status"] == "success"
    assert ("asterisk", "-rx", "logger rotate") in runner.calls
    assert ("mv", "--", "/var/log/asterisk/queue_log.1", "/var/log/asterisk/ofertaativa-queue_log-20260811T030000Z") in runner.calls
    assert ("gzip", "-t", "/var/log/asterisk/ofertaativa-messages.log-20260811T030000Z.gz") in runner.calls
    removed = [call[-1] for call in runner.calls if call and call[0] == "rm"]
    assert "/var/log/asterisk/messages.log.0.gz" not in removed
    assert removed == [
        "/var/log/asterisk/ofertaativa-messages.log-20260811T020000Z.gz",
        "/var/log/asterisk/ofertaativa-messages.log-20260811T010000Z.gz",
        "/var/log/asterisk/ofertaativa-queue_log-20260811T020000Z.gz",
        "/var/log/asterisk/ofertaativa-queue_log-20260811T010000Z.gz",
    ]


def test_invalid_limits_are_rejected_before_rotation():
    runner = FakeRunner(size=200 * 1024 * 1024)
    with pytest.raises(ValueError):
        logs.maintain_logs(runner, threshold_bytes=0, execute=True)
    with pytest.raises(ValueError):
        logs.maintain_logs(runner, keep=0, execute=True)
