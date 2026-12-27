"""Política de horário: persistência em UTC e apresentação no fuso do app."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

APP_TIMEZONE = os.getenv("APP_TIMEZONE", "America/Sao_Paulo")

try:
    APP_ZONE = ZoneInfo(APP_TIMEZONE)
except ZoneInfoNotFoundError as exc:
    raise RuntimeError(f"APP_TIMEZONE inválido ou indisponível: {APP_TIMEZONE}") from exc


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def app_now() -> datetime:
    return utc_now().astimezone(APP_ZONE)
