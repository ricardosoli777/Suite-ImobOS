import json
import os
import sys
from datetime import datetime, timedelta, timezone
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


@pytest.mark.parametrize("path", ["/imobos/v1/leads-summary", "/imobos/v1/ads-summary"])
def test_operational_endpoints_503_when_token_unconfigured(client, monkeypatch, path):
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN", raising=False)
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN_FILE", raising=False)
    resp = client.get(path)
    assert resp.status_code == 503
    assert resp.headers.get("cache-control") == "no-store"


@pytest.mark.parametrize("path", ["/imobos/v1/leads-summary", "/imobos/v1/ads-summary"])
def test_operational_endpoints_401_missing_or_wrong_bearer(client, monkeypatch, path):
    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-mobo-token-value")
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer wrong"}).status_code == 401


def test_leads_summary_200_counts_and_zero_pii(client, monkeypatch):
    from services import crm_service as crm_svc

    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-mobo-token-value")
    now = datetime.now(timezone.utc)
    fake_leads = [
        {
            "id": "1",
            "instancia_id": "RamonSDR",
            "nome": "Carlos Eduardo Silva",
            "telefone": "5511999998888",
            "email": "carlos.silva@example.com",
            "bsuid": "BSUID-SECRET-123",
            "origem": "meta-leads",
            "campanha": "Lancamento Torre Sul",
            "coluna_id": "RamonSDR__novo",
            "assigned_to": "",
            "assignment_status": "unassigned",
            "score": 82,
            "created_at": (now - timedelta(hours=1)).isoformat(),
        },
        {
            "id": "2",
            "instancia_id": "RamonSDR",
            "nome": "Mariana Souza",
            "telefone": "5511888887777",
            "email": "mariana@example.com",
            "bsuid": "BSUID-SECRET-456",
            "origem": "whatsapp",
            "campanha": "",
            "coluna_id": "RamonSDR__qualif",
            "assigned_to": "user-1",
            "assignment_status": "assigned",
            "score": 65,
            "created_at": (now - timedelta(days=3)).isoformat(),
        },
    ]
    fake_cols = [
        {"id": "RamonSDR__novo", "name": "Novo Lead"},
        {"id": "RamonSDR__qualif", "name": "Qualificando"},
    ]

    with patch.object(crm_svc, "get_leads", return_value=fake_leads), patch.object(
        crm_svc, "get_columns", return_value=fake_cols
    ):
        resp = client.get(
            "/imobos/v1/leads-summary?hours=24",
            headers={"Authorization": "Bearer test-mobo-token-value"},
        )

    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    data = resp.json()
    raw = json.dumps(data)

    for forbidden in (
        "5511999998888",
        "5511888887777",
        "carlos.silva@example.com",
        "mariana@example.com",
        "BSUID-SECRET-123",
        "BSUID-SECRET-456",
        "Eduardo",
        "Souza",
        "test-mobo-token-value",
    ):
        assert forbidden not in raw

    assert data["total_leads"] == 2
    assert data["novos_periodo"] == 1
    assert data["sem_atribuicao_periodo"] == 1
    assert data["recentes"][0]["primeiro_nome"] == "Carlos"
    assert data["recentes"][0]["coluna"] == "Novo Lead"
    assert len(data["alertas"]) == 1


def test_ads_summary_ranks_best_ad_alerts_and_masks_account(client, monkeypatch):
    import main
    from services import imobos_summary_service as svc

    svc.clear_ads_summary_cache()
    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-mobo-token-value")
    fake_instances = {
        "RamonSDR": {
            "meta_token": "EAA-super-secret-meta-token-999",
            "meta_ad_account_id": "1234567890123456",
        }
    }
    fake_ads = [
        {
            "ad_id": "ad1",
            "ad_name": "Reel Decorado A",
            "adset_name": "Aberto",
            "campaign_name": "Leads Torre Sul",
            "impressions": 4000,
            "reach": 3000,
            "frequency": 1.3,
            "quality_ranking": "ABOVE_AVERAGE",
            "clicks": 120,
            "spend": 90.0,
            "leads": 6,
            "cpm": 22.5,
            "cpc": 0.75,
            "ctr": 3.0,
            "cpl": 15.0,
        },
        {
            "ad_id": "ad2",
            "ad_name": "Video Antigo Sem Lead",
            "adset_name": "Aberto",
            "campaign_name": "Leads Torre Sul",
            "impressions": 2000,
            "reach": 1500,
            "frequency": 1.3,
            "quality_ranking": "AVERAGE",
            "clicks": 15,
            "spend": 55.0,
            "leads": 0,
            "cpm": 27.5,
            "cpc": 3.67,
            "ctr": 0.75,
            "cpl": None,
        },
    ]

    with patch.dict(main.instances, fake_instances, clear=True), patch.object(
        svc, "fetch_ad_level_insights", return_value=fake_ads
    ):
        resp = client.get(
            "/imobos/v1/ads-summary?date_preset=last_7d",
            headers={"Authorization": "Bearer test-mobo-token-value"},
        )

    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    data = resp.json()
    raw = json.dumps(data)

    for forbidden in ("EAA-super-secret-meta-token-999", "1234567890123456", "test-mobo-token-value"):
        assert forbidden not in raw

    assert data["configurado"] is True
    assert data["disponivel"] is True
    assert data["ad_account_masked"] == "…3456"
    assert data["melhor_anuncio"]["ad_name"] == "Reel Decorado A"
    assert data["melhor_anuncio"]["cpl"] == 15.0
    assert data["pior_anuncio_alerta"]["ad_name"] == "Video Antigo Sem Lead"
    assert data["pior_anuncio_alerta"]["motivo"] == "spend_sem_lead"
    assert data["totais"]["total_leads"] == 6
    assert data["totais"]["total_spend"] == 145.0
    assert len(data["alertas"]) == 2


def test_ads_summary_unconfigured_instance(client, monkeypatch):
    import main

    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-mobo-token-value")
    with patch.dict(main.instances, {"RamonSDR": {"meta_token": ""}}, clear=True):
        resp = client.get(
            "/imobos/v1/ads-summary",
            headers={"Authorization": "Bearer test-mobo-token-value"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["configurado"] is False
    assert data["disponivel"] is True


def test_owner_notification_auth_single_phone_masking_and_rate_limit(client, monkeypatch):
    import main

    main._reset_owner_notify_limit()
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN", raising=False)
    monkeypatch.delenv("IMOBOS_STATUS_TOKEN_FILE", raising=False)
    assert client.post("/imobos/v1/owner-notification", json={}).status_code == 503
    assert client.get("/imobos/v1/whatsapp-instances").status_code == 503

    monkeypatch.setenv("IMOBOS_STATUS_TOKEN", "test-mobo-token-value")
    hdr = {"Authorization": "Bearer test-mobo-token-value"}
    assert client.post("/imobos/v1/owner-notification", json={"phone": "5511999998888", "text": "oi"}).status_code == 401

    fake_insts = {
        "inst-1": {"provider": "evolution", "name": "Comercial", "api_url": "http://evo:4000", "api_key": "secret-evo-key"}
    }
    with patch.dict(main.instances, fake_insts, clear=True):
        lst = client.get("/imobos/v1/whatsapp-instances", headers=hdr)
        assert lst.status_code == 200
        assert "secret-evo-key" not in json.dumps(lst.json())
        assert lst.json()["instances"][0]["id"] == "inst-1"

        bad = client.post("/imobos/v1/owner-notification", headers=hdr, json={"phone": "5511999998888,5511888887777", "text": "oi"})
        assert bad.status_code == 400

        with patch.object(main, "send_whatsapp_message", return_value=(True, "ok")) as mock_send:
            ok = client.post("/imobos/v1/owner-notification", headers=hdr, json={"phone": "+55 (11) 99999-4321", "text": "Resumo teste"})
            assert ok.status_code == 200
            raw = json.dumps(ok.json())
            assert "999994321" not in raw
            assert "secret-evo-key" not in raw
            assert ok.json()["masked_phone"] == "…4321"
            assert mock_send.call_count == 1

            for _ in range(9):
                assert client.post("/imobos/v1/owner-notification", headers=hdr, json={"phone": "5511999994321", "text": "x"}).status_code == 200
            limited = client.post("/imobos/v1/owner-notification", headers=hdr, json={"phone": "5511999994321", "text": "x"})
            assert limited.status_code == 429
