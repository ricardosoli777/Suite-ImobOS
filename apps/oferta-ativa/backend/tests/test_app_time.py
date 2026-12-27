from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app_time import APP_TIMEZONE, APP_ZONE
from bridge_cleanup import next_scheduled_run


def test_default_application_timezone_is_sao_paulo():
    assert APP_TIMEZONE == "America/Sao_Paulo"
    winter = datetime(2026, 8, 9, 12, tzinfo=timezone.utc).astimezone(APP_ZONE)
    assert winter.utcoffset().total_seconds() == -3 * 60 * 60


def test_bridge_cleanup_runs_at_three_in_application_timezone():
    now = datetime(2026, 8, 9, 5, 30, tzinfo=timezone.utc)  # 02:30 em São Paulo
    scheduled = next_scheduled_run(now)
    assert scheduled.hour == 3
    assert scheduled.minute == 0
    assert scheduled.tzinfo == APP_ZONE
