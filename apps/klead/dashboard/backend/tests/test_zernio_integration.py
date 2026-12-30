"""Testes unitários da integração Zernio v2 no KLEAD (ADR-021 / MP-031)."""

import json
import os
import sys
import time
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

os.environ.setdefault("DASHBOARD_SECRET", "a" * 64)
os.environ.setdefault("WEBHOOK_SECRET", "b" * 64)

sys.path.insert(0, str(Path(__file__).parent.parent))

from services import zernio_service as zernio_svc


class _ImmediateThread:
    def __init__(self, *, target, **_kwargs):
        self.target = target

    def start(self):
        self.target()


def _headers(api_key: str = ""):
    return {
        "X-API-Key": api_key or os.environ["DASHBOARD_SECRET"],
        "X-Auth-Token": "fake-admin-token",
    }


def _signed_headers(secret: str, webhook_id: str, ts: int, raw_body: bytes) -> dict[str, str]:
    sig = zernio_svc.sign_standard_webhook(secret, webhook_id, ts, raw_body)
    return {
        "webhook-id": webhook_id,
        "webhook-timestamp": str(ts),
        "webhook-signature": sig,
        "content-type": "application/json",
    }


def test_zernio_config_status_bindings_and_disconnect():
    import main as m

    zernio_svc.reset_memory_state()
    client = TestClient(m.app)
    actor = {"email": "owner@test.com", "funcao": "admin", "allowed_instances": ["inst-z"]}

    with patch.dict(m.instances, {"inst-z": {"status": "idle", "meta_capi_enabled": True}}, clear=True), \
         patch("services.auth_service.verify_token", return_value=actor), \
         patch.object(m.app.state, "save_instance_config") as save_cfg:

        # Rejeita tentativa de ativar Meta Manual e Zernio CAPI ao mesmo tempo
        bad = client.put(
            "/integrations/zernio/config/inst-z",
            headers=_headers(),
            json={
                "enabled": True,
                "api_key": "zn_secret_key",
                "webhook_secret": "whsec_dGVzdHNlY3JldA==",
                "intake_authority": "zernio",
                "capi_transport": "zernio",
                "meta_capi_enabled": True,
            },
        )
        assert bad.status_code == 400

        # Salvar config Zernio válida desliga meta_capi_enabled e mascara API key
        ok_cfg = client.put(
            "/integrations/zernio/config/inst-z",
            headers=_headers(),
            json={
                "enabled": True,
                "api_key": "zn_secret_key_123456",
                "webhook_secret": "whsec_dGVzdHNlY3JldA==",
                "intake_authority": "zernio",
                "capi_transport": "zernio",
            },
        )
        assert ok_cfg.status_code == 200
        data = ok_cfg.json()
        assert data["enabled"] is True
        assert data["configured"] is True
        assert "zn_secret_key_123456" not in json.dumps(data)
        assert data["effective_capi_transport"] == "zernio"
        assert m.instances["inst-z"]["meta_capi_enabled"] is False

        # Rejeita modos inválidos
        assert client.put(
            "/integrations/zernio/config/inst-z",
            headers=_headers(),
            json={"enabled": True, "intake_authority": "invalido"},
        ).status_code == 400

        # Salvar bindings
        bind = client.put(
            "/integrations/zernio/bindings/inst-z",
            headers=_headers(),
            json={"account_id": "acc_1", "page_id": "page_1", "form_ids": ["form_1"], "intake_authority": "zernio"},
        )
        assert bind.status_code == 200
        assert bind.json()["account_id"] == "acc_1"
        assert bind.json()["page_id"] == "page_1"
        assert bind.json()["form_ids"] == ["form_1"]

        # Status
        st = client.get("/integrations/zernio/status/inst-z", headers=_headers())
        assert st.status_code == 200
        assert st.json()["webhook_secret_configured"] is True

        # Desconectar limpa credenciais sem perder histórico
        dc = client.delete("/integrations/zernio/config/inst-z", headers=_headers())
        assert dc.status_code == 200
        assert m.instances["inst-z"]["zernio_enabled"] is False
        assert m.instances["inst-z"]["zernio_api_key"] == ""
        assert m.instances["inst-z"]["zernio_capi_transport"] == "disabled"
        assert save_cfg.call_count >= 3


def test_zernio_webhook_security_dedupe_shadow_and_accept():
    import main as m

    zernio_svc.reset_memory_state()
    client = TestClient(m.app)
    secret = "whsec_dGVzdF9zZWNyZXRfMTIzNDU2"
    now_ts = int(time.time())
    payload = {
        "eventId": "evt_001",
        "eventType": "lead.received",
        "timestamp": "2026-12-27T03:30:00Z",
        "data": {
            "leadgenId": "99887766",
            "pageId": "page_1",
            "formId": "form_1",
            "accountId": "acc_1",
            "campaignName": "Campanha Teste",
            "fields": {"nome": "Maria Silva", "telefone": "(11) 98888-7777", "email": "maria@test.com", "interesse": "2 dorms"},
        },
    }
    raw_body = json.dumps(payload).encode("utf-8")

    inst_map = {
        "inst-z": {
            "zernio_enabled": True,
            "zernio_api_key": "zn_key",
            "zernio_webhook_secret": secret,
            "zernio_account_id": "acc_1",
            "zernio_page_id": "page_1",
            "zernio_form_ids": ["form_1"],
            "zernio_intake_authority": "zernio",
        }
    }

    with patch.dict(m.instances, inst_map, clear=True), \
         patch("routers.zernio.crm_svc.upsert_lead", return_value={"id": "lead-1", "nome": "Maria Silva", "telefone": "5511988887777", "leadgen_id": "99887766"}) as upsert, \
         patch.object(m.app.state, "seed_meta_form_conversation") as seed_conv:

        # Assinatura inválida -> 401
        r_bad = client.post(
            "/integrations/zernio/webhook",
            content=raw_body,
            headers={"webhook-id": "msg_1", "webhook-timestamp": str(now_ts), "webhook-signature": "v1,AAAA", "content-type": "application/json"},
        )
        assert r_bad.status_code == 401

        # Timestamp expirado -> 401
        old_ts = now_ts - 600
        r_old = client.post(
            "/integrations/zernio/webhook",
            content=raw_body,
            headers=_signed_headers(secret, "msg_old", old_ts, raw_body),
        )
        assert r_old.status_code == 401

        # Payload > 256 KiB -> 413
        big_body = b"x" * (zernio_svc.MAX_WEBHOOK_BYTES + 1)
        r_big = client.post(
            "/integrations/zernio/webhook",
            content=big_body,
            headers=_signed_headers(secret, "msg_big", now_ts, big_body),
        )
        assert r_big.status_code == 413

        # Válido -> 200 e encaminha ao CRM + inbox
        r_ok = client.post(
            "/integrations/zernio/webhook",
            content=raw_body,
            headers=_signed_headers(secret, "msg_1", now_ts, raw_body),
        )
        assert r_ok.status_code == 200
        assert r_ok.json()["status"] == "accepted"
        assert upsert.call_count == 1
        assert upsert.call_args.kwargs["leadgen_id"] == "99887766"
        assert seed_conv.call_count == 1

        # Duplicata de entrega -> 200 sem duplicar CRM/inbox
        r_dup = client.post(
            "/integrations/zernio/webhook",
            content=raw_body,
            headers=_signed_headers(secret, "msg_1", now_ts, raw_body),
        )
        assert r_dup.status_code == 200
        assert r_dup.json()["status"] == "duplicate_delivery"
        assert upsert.call_count == 1

        # Sem vínculo -> pending_binding sem chamar CRM
        unbound = json.loads(raw_body)
        unbound["eventId"] = "evt_unbound"
        unbound["data"]["pageId"] = "page_desconhecida"
        unbound["data"]["leadgenId"] = "11223344"
        u_raw = json.dumps(unbound).encode("utf-8")
        r_unb = client.post(
            "/integrations/zernio/webhook",
            content=u_raw,
            headers=_signed_headers(secret, "msg_unb", now_ts, u_raw),
        )
        assert r_unb.status_code == 200
        assert r_unb.json()["status"] == "pending_binding"
        assert upsert.call_count == 1

        # Shadow compare registra sem duplicar efeito no CRM
        m.instances["inst-z"]["zernio_intake_authority"] = "shadow_compare"
        sh = json.loads(raw_body)
        sh["eventId"] = "evt_shadow"
        sh["data"]["leadgenId"] = "55667788"
        sh_raw = json.dumps(sh).encode("utf-8")
        r_sh = client.post(
            "/integrations/zernio/webhook",
            content=sh_raw,
            headers=_signed_headers(secret, "msg_sh", now_ts, sh_raw),
        )
        assert r_sh.status_code == 200
        assert r_sh.json()["status"] == "shadow_recorded"
        assert upsert.call_count == 1


def test_capi_exclusivity_in_queue_helper():
    import main as m

    lead = {"id": "lead-1", "instancia_id": "inst-1", "leadgen_id": "9999", "telefone": "(11) 98888-7777"}

    # Modo zernio -> chama somente send_zernio_capi_event
    inst_z = {
        "id": "inst-1",
        "zernio_enabled": True,
        "zernio_api_key": "zn_tok",
        "zernio_capi_transport": "zernio",
        "meta_capi_enabled": False,
    }
    with patch.object(m.threading, "Thread", _ImmediateThread), \
         patch.object(m.zernio_service, "send_zernio_capi_event", return_value=(True, "")) as z_send, \
         patch.object(m, "send_meta_capi_event", return_value=(True, "")) as m_send:
        m._maybe_queue_meta_capi_event(inst_z, lead, "crm", event_name="Contact")
    z_send.assert_called_once()
    m_send.assert_not_called()

    # Modo meta_manual -> chama somente send_meta_capi_event
    inst_m = {
        "id": "inst-1",
        "zernio_capi_transport": "meta_manual",
        "meta_capi_enabled": True,
        "meta_capi_event_source_id": "px_1",
        "meta_capi_access_token": "tok_1",
    }
    with patch.object(m.threading, "Thread", _ImmediateThread), \
         patch.object(m.zernio_service, "send_zernio_capi_event", return_value=(True, "")) as z_send, \
         patch.object(m, "send_meta_capi_event", return_value=(True, "")) as m_send:
        m._maybe_queue_meta_capi_event(inst_m, lead, "crm", event_name="Contact")
    m_send.assert_called_once()
    z_send.assert_not_called()

    # Modo disabled -> não chama nenhum
    inst_d = {"id": "inst-1", "zernio_capi_transport": "disabled", "meta_capi_enabled": True}
    with patch.object(m.threading, "Thread", _ImmediateThread), \
         patch.object(m.zernio_service, "send_zernio_capi_event") as z_send, \
         patch.object(m, "send_meta_capi_event") as m_send:
        m._maybe_queue_meta_capi_event(inst_d, lead, "crm", event_name="Contact")
    z_send.assert_not_called()
    m_send.assert_not_called()


def test_build_zernio_tracking_event_all_6_stages():
    lead = {
        "id": "lead-42",
        "leadgen_id": "1234567890",
        "nome": "Ana Costa",
        "telefone": "(21) 97777-6666",
        "email": " Ana@Example.COM ",
    }
    expected = {
        "lead": "Lead",
        "contato": "Contact",
        "contato_quente": "ContatoQuente",
        "agendamento": "Schedule",
        "visita": "Visita",
        "venda": "Purchase",
    }
    for stage_key, ev_name in expected.items():
        val = 520000.0 if stage_key == "venda" else None
        payload = zernio_svc.build_zernio_tracking_event(stage_key, lead, value_brl=val, event_time=1766800000)
        assert payload["eventName"] == ev_name
        assert payload["eventId"] == f"1234567890:{ev_name}:{stage_key}"
        assert payload["user"]["phone"] == "5521977776666"
        assert payload["user"]["email"] == "ana@example.com"
        assert payload["user"]["firstName"] == "Ana"
        assert payload["user"]["lastName"] == "Costa"
        if stage_key == "venda":
            assert payload["value"] == 520000.0
            assert payload["currency"] == "BRL"


class _FakeResp:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self._body = body

    def json(self):
        return self._body


def test_list_authorized_accounts_v2_data_enriched_with_v1_metadata():
    def _fake_get(url, headers=None, timeout=None):
        if "/v2/accounts" in url:
            return _FakeResp(200, {
                "data": [
                    {
                        "id": "acc_fb_123",
                        "platform": "facebook",
                        "displayName": "Minha Pagina",
                        "username": "minhapagina",
                        "status": "connected",
                    },
                    {
                        "id": "acc_ig_456",
                        "platform": "instagram",
                        "displayName": "Meu IG",
                        "username": "meuig",
                        "status": "connected",
                    },
                ],
                "pagination": {"page": 1},
            })
        return _FakeResp(200, {
            "accounts": [
                {
                    "_id": "acc_fb_123",
                    "metadata": {
                        "selectedPageId": "9988776655",
                        "selectedPageName": "Pagina Oficial FB",
                        "leadgenSubscribed": True,
                    },
                }
            ]
        })

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, accounts, detail = zernio_svc.list_authorized_accounts("zn_test_key")

    assert ok is True
    assert detail == ""
    assert len(accounts) == 2
    fb, ig = accounts[0], accounts[1]
    assert fb["id"] == "acc_fb_123"
    assert fb["name"] == "Minha Pagina"
    assert fb["page_id"] == "9988776655"
    assert fb["page_name"] == "Pagina Oficial FB"
    assert fb["leadgen_subscribed"] is True
    assert ig["id"] == "acc_ig_456"
    assert ig["page_id"] == ""
    assert ig["leadgen_subscribed"] is None


def test_list_authorized_accounts_v2_survives_v1_failure():
    def _fake_get(url, headers=None, timeout=None):
        if "/v2/accounts" in url:
            return _FakeResp(200, {
                "data": [{"id": "acc_1", "platform": "facebook", "displayName": "FB Teste", "status": "connected"}],
            })
        raise RuntimeError("v1 timeout")

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, accounts, detail = zernio_svc.list_authorized_accounts("zn_test_key")

    assert ok is True
    assert detail == ""
    assert len(accounts) == 1
    assert accounts[0]["id"] == "acc_1"
    assert accounts[0]["page_id"] == ""
    assert accounts[0]["leadgen_subscribed"] is None


def test_list_authorized_accounts_legacy_accounts_envelope():
    def _fake_get(url, headers=None, timeout=None):
        if "/v2/accounts" in url:
            return _FakeResp(200, {
                "accounts": [{"_id": "acc_legacy", "platform": "facebook", "name": "Conta Legada", "pageId": "112233"}],
            })
        return _FakeResp(404, {})

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, accounts, detail = zernio_svc.list_authorized_accounts("zn_test_key")

    assert ok is True
    assert detail == ""
    assert len(accounts) == 1
    assert accounts[0]["id"] == "acc_legacy"
    assert accounts[0]["name"] == "Conta Legada"
    assert accounts[0]["page_id"] == "112233"


def test_list_authorized_assets_pages_bms_and_ad_accounts():
    def _fake_get(url, headers=None, timeout=None, params=None):
        if url.endswith("/v2/accounts"):
            return _FakeResp(200, {
                "data": [
                    {"id": "acc_fb", "platform": "facebook", "displayName": "Perfil FB", "username": "perfilfb", "status": "connected"},
                    {"id": "acc_ig", "platform": "instagram", "displayName": "Perfil IG", "username": "perfilig", "status": "connected"},
                    {"id": "acc_ads", "platform": "metaads", "displayName": "Perfil Ads", "username": "perfilads", "status": "connected"},
                ],
                "pagination": {"hasMore": False, "nextCursor": None},
            })
        if url.endswith("/api/v1/accounts"):
            return _FakeResp(200, {
                "accounts": [
                    {
                        "_id": "acc_fb",
                        "metadata": {
                            "selectedPageId": "pg_default",
                            "selectedPageName": "Pagina Padrao",
                            "leadgenSubscribed": True,
                        },
                    }
                ]
            })
        if "/v2/accounts/acc_fb/destinations" in url:
            return _FakeResp(200, {
                "data": [
                    {"id": "pg_default", "name": "Pagina Padrao", "username": "padrao", "category": "Imovel"},
                    {"id": "pg_ramon", "name": "Ramon Imoveis", "username": "ramonabc", "category": "Marketing"},
                ],
                "pagination": {"hasMore": False, "nextCursor": None},
            })
        if url.endswith("/v2/ad-accounts"):
            return _FakeResp(200, {
                "data": [
                    {"id": "z_ad_1", "name": "Conta Alpha", "platform": "facebook", "businessName": "BM Ramon", "status": "1", "currency": "BRL"},
                    {"id": "z_ad_2", "name": "Conta Beta", "platform": "facebook", "businessName": "BM Ramon", "status": "1", "currency": "BRL"},
                    {"id": "z_ad_3", "name": "Conta Gamma", "platform": "facebook", "businessName": "BM Kadosh", "status": "3", "currency": "USD"},
                ],
                "pagination": {"hasMore": False, "nextCursor": None},
            })
        if "/api/v1/ads/accounts?accountId=acc_ads" in url:
            return _FakeResp(200, {
                "accounts": [
                    {"id": "act_111", "name": "Conta Alpha", "businessName": "BM Ramon", "businessId": "bm_ramon_id"},
                    {"id": "act_222", "name": "Conta Beta", "businessName": "BM Ramon", "businessId": "bm_ramon_id"},
                    {"id": "act_333", "name": "Conta Gamma", "businessName": "BM Kadosh", "businessId": "bm_kadosh_id"},
                ]
            })
        return _FakeResp(404, {})

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, assets, detail = zernio_svc.list_authorized_assets("zn_test_key")

    assert ok is True
    assert detail == ""
    assert len(assets["accounts"]) == 3
    assert len(assets["pages"]) == 2
    by_page = {p["page_id"]: p for p in assets["pages"]}
    assert by_page["pg_default"]["is_default_webhook_page"] is True
    assert by_page["pg_ramon"]["is_default_webhook_page"] is False
    assert by_page["pg_ramon"]["page_name"] == "Ramon Imoveis"
    assert len(assets["ad_accounts"]) == 3
    by_ad = {a["id"]: a for a in assets["ad_accounts"]}
    assert by_ad["z_ad_1"]["meta_ad_account_id"] == "act_111"
    assert by_ad["z_ad_1"]["business_id"] == "bm_ramon_id"
    assert by_ad["z_ad_1"]["connection_id"] == "acc_ads"
    assert len(assets["business_managers"]) == 2
    assert assets["business_managers"][0]["business_name"] == "BM Ramon"
    assert assets["business_managers"][0]["ad_accounts_count"] == 2
    assert assets["business_managers"][1]["business_name"] == "BM Kadosh"


def test_list_authorized_assets_survives_partial_upstream_errors():
    def _fake_get(url, headers=None, timeout=None, params=None):
        if url.endswith("/v2/accounts"):
            return _FakeResp(200, {
                "data": [{"id": "acc_fb", "platform": "facebook", "displayName": "Perfil FB", "status": "connected"}],
            })
        if url.endswith("/api/v1/accounts"):
            return _FakeResp(200, {
                "accounts": [{
                    "_id": "acc_fb",
                    "metadata": {"selectedPageId": "pg_only", "selectedPageName": "Pagina Unica", "leadgenSubscribed": True},
                }]
            })
        if "/destinations" in url or "/ad-accounts" in url:
            raise RuntimeError("upstream timeout")
        if "/facebook-page" in url:
            return _FakeResp(502, {})
        return _FakeResp(404, {})

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, assets, detail = zernio_svc.list_authorized_assets("zn_test_key")

    assert ok is True
    assert detail == ""
    assert len(assets["pages"]) == 1
    assert assets["pages"][0]["page_id"] == "pg_only"
    assert assets["pages"][0]["page_name"] == "Pagina Unica"
    assert assets["pages"][0]["is_default_webhook_page"] is True
    assert assets["ad_accounts"] == []
    assert assets["business_managers"] == []


def test_list_page_lead_forms_and_routes():
    import main as m

    captured = {}

    def _fake_get(url, headers=None, timeout=None, params=None):
        if "/lead-forms" in url:
            captured["url"] = url
            captured["params"] = params
            return _FakeResp(200, {
                "data": [
                    {"id": "f_arch", "name": "Antigo", "status": "ARCHIVED"},
                    {"id": "f_z", "name": "Zeta Form", "status": "ACTIVE", "leadsCount": 12},
                    {"id": "f_a", "name": "Alpha Form", "status": "ACTIVE"},
                ],
                "pagination": {"hasMore": False, "nextCursor": None},
            })
        if url.endswith("/v2/accounts"):
            return _FakeResp(200, {
                "data": [{"id": "acc_fb", "platform": "facebook", "displayName": "FB", "status": "connected"}],
            })
        return _FakeResp(404, {})

    with patch("services.zernio_service.requests.get", side_effect=_fake_get):
        ok, forms, detail = zernio_svc.list_page_lead_forms("zn_key", "acc_fb", "pg_2")

    assert ok is True
    assert detail == ""
    assert captured["params"] == {"pageId": "pg_2"}
    assert [f["id"] for f in forms] == ["f_a", "f_z", "f_arch"]
    assert forms[1]["leads_count"] == 12

    client = TestClient(m.app)
    actor = {"email": "owner@test.com", "funcao": "admin", "allowed_instances": ["inst-z"]}
    with patch.dict(m.instances, {"inst-z": {"zernio_enabled": True, "zernio_api_key": "zn_key"}}, clear=True), \
         patch("services.auth_service.verify_token", return_value=actor), \
         patch("services.zernio_service.requests.get", side_effect=_fake_get):

        r_acc = client.get("/integrations/zernio/accounts/inst-z", headers=_headers())
        assert r_acc.status_code == 200
        body_acc = r_acc.json()
        assert body_acc["ok"] is True
        assert "accounts" in body_acc
        assert "pages" in body_acc
        assert "ad_accounts" in body_acc
        assert "business_managers" in body_acc

        r_forms = client.get("/integrations/zernio/lead-forms/inst-z?account_id=acc_fb&page_id=pg_2", headers=_headers())
        assert r_forms.status_code == 200
        assert [f["id"] for f in r_forms.json()["forms"]] == ["f_a", "f_z", "f_arch"]

        r_missing_acc = client.get("/integrations/zernio/lead-forms/inst-z", headers=_headers())
        assert r_missing_acc.status_code == 400
