"""Trava de concorrência e estado privado do instalador imobOS (MP-070)."""

from .lock import InstallerLock, InstallerLockError
from .store import StateStore

__all__ = ["InstallerLock", "InstallerLockError", "StateStore"]
