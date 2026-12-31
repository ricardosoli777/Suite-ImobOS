import json
import os
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DASHBOARD_SECRET", "test-dashboard-secret-for-unit-tests")


@pytest.fixture()
def client():
    import main
    return TestClient(main.app)


def test_connections_status_503_when_token_unconfigured(client, monkeypatch):
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN", raising=False)
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN_FILE", raising=False)
    resp = client.get("/imobos/v1/connections")
    assert resp.status_code == 503
    assert resp.headers.get("cache-control") == "no-store"


def test_connections_status_401_missing_or_wrong_bearer(client, monkeypatch):
    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-adapter-secret-value")
    assert client.get("/imobos/v1/connections").status_code == 401
    assert client.get(
        "/imobos/v1/connections",
        headers={"Authorization": "Bearer wrong-token"},
    ).status_code == 401


def test_connections_status_200_returns_booleans_without_secrets(client, monkeypatch):
    import main

    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-adapter-secret-value")
    fake_instances = {
        "instancia_secreta_abc": {
            "provider": "evolution",
            "api_url": "http://evo.internal:4000",
            "api_key": "evo-secret-999",
            "meta_token": "EAA-meta-secret-888",
            "meta_ad_account_id": "123456789",
            "meta_capi_enabled": True,
            "meta_capi_access_token": "EAA-capi-secret-777",
            "zernio_enabled": True,
            "zernio_api_key": "sk_zernio_secret_666",
            "zernio_webhook_secret": "",
            "key_gemini": "AIza-gemini-secret-555",
            "key_openai": "",
            "openai_key": "",
            "key_anthropic": "",
            "key_groq": "gsk-groq-secret-444",
        }
    }
    with patch.dict(main.instances, fake_instances, clear=True), patch.object(
        main, "_probe_evolution_reachable", return_value=True
    ):
        resp = client.get(
            "/imobos/v1/connections",
            headers={"Authorization": "Bearer test-adapter-secret-value"},
        )

    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    data = resp.json()
    raw = json.dumps(data)

    # Zero segredos e zero nomes de instância no retorno
    for forbidden in (
        "instancia_secreta_abc",
        "evo-secret-999",
        "EAA-meta-secret-888",
        "EAA-capi-secret-777",
        "sk_zernio_secret_666",
        "AIza-gemini-secret-555",
        "gsk-groq-secret-444",
        "123456789",
        "test-adapter-secret-value",
    ):
        assert forbidden not in raw

    assert data["total_instances"] == 1
    assert data["whatsapp_evolution"] == {
        "status": "healthy",
        "configured_count": 1,
        "evolution_reachable": True,
    }
    assert data["meta_manual"] == {
        "status": "healthy",
        "configured_count": 1,
        "has_ad_account": True,
        "has_capi": True,
    }
    assert data["zernio_v2"] == {
        "status": "degraded",
        "configured_count": 1,
        "has_webhook_secret": False,
    }
    assert data["ai_providers"] == {
        "status": "healthy",
        "providers": ["gemini", "groq"],
        "configured_count": 2,
    }
