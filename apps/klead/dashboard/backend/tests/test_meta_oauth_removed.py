"""Garante remoção completa do Meta OAuth por App e preservação do modo manual (ADR-021)."""

import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

os.environ.setdefault("DASHBOARD_SECRET", "a" * 64)
os.environ.setdefault("WEBHOOK_SECRET", "b" * 64)

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_meta_oauth_routes_are_removed():
    import main as m

    client = TestClient(m.app)
    headers = {"X-API-Key": os.environ["DASHBOARD_SECRET"]}

    for method, path in (
        ("GET", "/meta/connect/inst1"),
        ("GET", "/meta/callback?code=abc&state=xyz"),
        ("GET", "/meta/assets/inst1"),
        ("POST", "/meta/assets/inst1"),
        ("DELETE", "/meta/disconnect/inst1"),
        ("GET", "/meta/status/inst1"),
    ):
        resp = client.request(method, path, headers=headers)
        assert resp.status_code == 404, f"{method} {path} retornou {resp.status_code}"


def test_manual_meta_credentials_preserved_without_oauth():
    from core.state import instances, instances_lock
    from routers import instances as router

    previous = dict(instances)
    saved = []
    state = SimpleNamespace(
        save_instance_config=lambda iid: saved.append(iid),
        validate_api_url=lambda value: value,
        is_masked_secret=lambda value: False,
        mask_secret=lambda value: "***" if value else "",
        normalize_meta_ad_account_id=lambda value: value if value.startswith("act_") or not value else f"act_{value}",
        validate_meta_token=lambda *_args: {"ok": True},
        subscribe_meta_page_leadgen=lambda *_args: {"ok": True},
        meta_health_cache={},
    )
    request = SimpleNamespace(app=SimpleNamespace(state=state))
    actor = {"email": "owner@test.com", "funcao": "admin", "allowed_instances": ["inst-manual"]}

    with instances_lock:
        instances.clear()
        instances["inst-manual"] = {"status": "idle", "api_url": "", "prompt": ""}
    try:
        with patch.object(router, "_require_admin", return_value=actor), patch.object(
            router.auth_svc, "can_access_instance", return_value=True
        ), patch.object(
            router._requests,
            "get",
            return_value=SimpleNamespace(status_code=200, json=lambda: {"id": "capi-user-1"}),
        ):
            put_res = router.update_credentials(
                "inst-manual",
                router.UpdateInstancePayload(
                    provider="meta",
                    meta_page_id="123456789",
                    meta_ad_account_id="987654321",
                    meta_token="manual-meta-token",
                    meta_capi_enabled=True,
                    meta_capi_event_source_id="pixel-123",
                    meta_capi_access_token="capi-token",
                ),
                request,
                _="key",
            )
            assert put_res["ok"] is True

            get_res = router.get_credentials("inst-manual", request, _="key")
            assert get_res["meta_page_id"] == "123456789"
            assert get_res["meta_ad_account_id"] == "act_987654321"
            assert get_res["meta_capi_enabled"] is True
            assert get_res["meta_capi_event_source_id"] == "pixel-123"
            assert get_res["meta_token"] == "***"
            assert get_res["meta_capi_access_token"] == "***"
            assert "inst-manual" in saved
    finally:
        with instances_lock:
            instances.clear()
            instances.update(previous)
