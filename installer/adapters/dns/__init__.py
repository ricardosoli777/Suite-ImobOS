"""Adaptador DNS idempotente do instalador imobOS (MP-071)."""

from .reconciler import build_desired_dns_records, reconcile_dns, rollback_dns

__all__ = ["build_desired_dns_records", "reconcile_dns", "rollback_dns"]
