import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


@pytest.fixture()
def client():
    import main
    return TestClient(main.app)


def test_imobos_connections_503_when_token_missing(client, monkeypatch):
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN", raising=False)
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN_FILE", raising=False)
    resp = client.get("/imobos/v1/connections")
    assert resp.status_code == 503
    assert resp.headers.get("cache-control") == "no-store"


def test_imobos_connections_401_on_invalid_bearer(client, monkeypatch):
    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "oferta-test-token-123")
    assert client.get("/imobos/v1/connections").status_code == 401
    assert client.get(
        "/imobos/v1/connections",
        headers={"Authorization": "Bearer wrong"},
    ).status_code == 401


def test_imobos_connections_200_healthy_and_degraded(client, monkeypatch):
    import main

    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "oferta-test-token-123")
    monkeypatch.setenv("SIP_AGENT_DOMAIN", "oferta.imobos.win")

    with patch.object(main, "_probe_asterisk_ari", new=AsyncMock(return_value=True)):
        resp = client.get(
            "/imobos/v1/connections",
            headers={"Authorization": "Bearer oferta-test-token-123"},
        )
    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    body = resp.json()
    raw = json.dumps(body)
    assert "oferta-test-token-123" not in raw
    assert body["status"] == "healthy"
    assert body["sip_webrtc"]["ari_connected"] is True
    assert body["sip_webrtc"]["sip_domain_configured"] is True

    with patch.object(main, "_probe_asterisk_ari", new=AsyncMock(return_value=False)):
        resp2 = client.get(
            "/imobos/v1/connections",
            headers={"Authorization": "Bearer oferta-test-token-123"},
        )
    assert resp2.status_code == 200
    body2 = resp2.json()
    assert body2["status"] == "degraded"
    assert body2["sip_webrtc"]["ari_connected"] is False
