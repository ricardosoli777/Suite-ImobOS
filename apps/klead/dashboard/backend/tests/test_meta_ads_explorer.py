"""
Testes do explorador de Meta Ads (somente modo manual com meta_token, ADR-021).

Garante que requisições para contas fora das autorizadas pelo meta_token da instância
sejam bloqueadas com 403 (fail-closed), que a listagem de BMs/contas e campanhas use
Bearer token sem vazar segredos e que a paginação/agrupamento funcione corretamente.
"""

import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
import requests
from fastapi import HTTPException

os.environ.setdefault("DASHBOARD_SECRET", "a" * 64)
os.environ.setdefault("WEBHOOK_SECRET", "b" * 64)

sys.path.insert(0, str(Path(__file__).parent.parent))

import routers.webhook as webhook_module
from services import meta_graph_service as graph


def _request():
    return SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))


def _response(body, status=200):
    return Mock(status_code=status, json=Mock(return_value=body), text="erro simulado")


class TestResolveAdsAccountAndToken:
    def test_conta_fora_das_autorizadas_e_bloqueada(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(True, [], {"act_111", "act_222"}, ""),
        ):
            with pytest.raises(HTTPException) as exc:
                webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_999")
        assert exc.value.status_code == 403

    def test_falha_graph_api_bloqueia_fail_closed(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(False, [], set(), "http_400"),
        ):
            with pytest.raises(HTTPException) as exc:
                webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_222")
        assert exc.value.status_code == 403

    def test_outra_conta_autorizada_pelo_token_funciona(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(True, [], {"act_111", "act_222"}, ""),
        ):
            account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "222")
        assert account == "act_222"
        assert token == "manual-token-inst-a"

    def test_sem_conta_padrao_aceita_conta_autorizada_pelo_token(self):
        inst = {"meta_ad_account_id": "", "meta_token": "manual-token-inst-a"}
        with patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(True, [], {"act_222"}, ""),
        ):
            account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_222")
        assert account == "act_222"
        assert token == "manual-token-inst-a"

    def test_pedindo_a_propria_conta_nao_chama_meta_api(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with patch.object(webhook_module, "get_cached_ad_accounts_tree") as tree_mock:
            account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_111")
        assert account == "act_111"
        assert token == "manual-token-inst-a"
        tree_mock.assert_not_called()

    def test_sem_conta_pedida_usa_a_propria_sem_chamar_meta_api(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with patch.object(webhook_module, "get_cached_ad_accounts_tree") as tree_mock:
            account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "")
        assert account == "act_111"
        assert token == "manual-token-inst-a"
        tree_mock.assert_not_called()


class TestMetaGraphExplorerHelpers:
    def setup_method(self):
        graph.clear_ad_accounts_cache()

    def test_fetch_ad_accounts_tree_agrupa_bms_pagina_e_deduplica(self):
        page1 = {
            "data": [
                {"id": "act_2", "account_id": "2", "name": "Conta B", "account_status": 1, "business": {"id": "bm1", "name": "BM Zeta"}},
                {"id": "act_3", "account_id": "3", "name": "Pessoal", "account_status": 1},
            ],
            "paging": {"cursors": {"after": "CUR1"}, "next": "https://graph.facebook.com/next"},
        }
        page2 = {
            "data": [
                {"id": "act_1", "account_id": "1", "name": "Conta A", "account_status": 1, "business": {"id": "bm1", "name": "BM Zeta"}},
                {"id": "act_2", "account_id": "2", "name": "Conta B", "account_status": 1, "business": {"id": "bm1", "name": "BM Zeta"}},
                {"id": "act_4", "account_id": "4", "name": "Alpha", "account_status": 2, "business": {"id": "bm2", "name": "BM Alpha"}},
            ],
            "paging": {},
        }
        with patch.object(graph.requests, "get", side_effect=[_response(page1), _response(page2)]) as get_mock:
            ok, businesses, allowed, err = graph.fetch_ad_accounts_tree("SECRET-TOK")

        assert ok is True
        assert err == ""
        assert allowed == {"act_1", "act_2", "act_3", "act_4"}
        assert [b["id"] for b in businesses] == ["bm2", "bm1", "personal"]
        assert [a["id"] for a in businesses[1]["ad_accounts"]] == ["act_1", "act_2"]
        assert businesses[2]["name"] == "Conta pessoal"
        for call in get_mock.call_args_list:
            assert call.args == ("https://graph.facebook.com/v27.0/me/adaccounts",)
            assert call.kwargs["headers"] == {"Authorization": "Bearer SECRET-TOK"}
            assert "access_token" not in call.kwargs["params"]
        assert get_mock.call_args_list[1].kwargs["params"]["after"] == "CUR1"

    def test_fetch_ad_accounts_tree_nao_vaza_token_em_erro(self, caplog):
        with patch.object(graph.requests, "get", side_effect=requests.Timeout("SECRET-TOK")):
            ok, businesses, allowed, err = graph.fetch_ad_accounts_tree("SECRET-TOK")
        assert ok is False
        assert businesses == []
        assert allowed == set()
        assert err == "request_error"
        assert "SECRET-TOK" not in caplog.text

    def test_fetch_account_campaigns_normaliza_orcamento_sem_vazar_token(self, caplog):
        body = {
            "data": [
                {"id": "c1", "name": "Camp 1", "status": "ACTIVE", "effective_status": "ACTIVE", "objective": "OUTCOME_LEADS", "daily_budget": "5000"},
                {"id": "c2", "name": "Camp 2", "status": "PAUSED", "daily_budget": "invalido"},
            ]
        }
        with patch.object(graph.requests, "get", return_value=_response(body)) as get_mock:
            ok, campaigns, err = graph.fetch_account_campaigns("12345", "SECRET-TOK")
        assert ok is True
        assert err == ""
        assert get_mock.call_args.args == ("https://graph.facebook.com/v27.0/act_12345/campaigns",)
        assert get_mock.call_args.kwargs["headers"] == {"Authorization": "Bearer SECRET-TOK"}
        assert "access_token" not in get_mock.call_args.kwargs["params"]
        assert campaigns[0]["daily_budget"] == 50.0
        assert campaigns[1]["daily_budget"] is None
        assert campaigns[1]["effective_status"] == "PAUSED"
        assert "SECRET-TOK" not in caplog.text

    def test_cache_evita_chamada_repetida_ate_refresh(self):
        body = {"data": [{"id": "act_1", "account_id": "1", "name": "C1", "account_status": 1, "business": {"id": "b1", "name": "B1"}}]}
        with patch.object(graph.requests, "get", return_value=_response(body)) as get_mock:
            ok1, _, _, _ = graph.get_cached_ad_accounts_tree("inst-a", "tok-1")
            ok2, _, _, _ = graph.get_cached_ad_accounts_tree("inst-a", "tok-1")
            ok3, _, _, _ = graph.get_cached_ad_accounts_tree("inst-a", "tok-1", force_refresh=True)
        assert ok1 and ok2 and ok3
        assert get_mock.call_count == 2


class TestMetaExplorerEndpoints:
    def test_get_meta_ads_accounts_retorna_formato_frontend(self):
        businesses = [{"id": "bm1", "name": "ORicaSoares", "ad_accounts": [{"id": "act_1", "account_id": "1", "name": "Conta 1", "status": "1"}]}]
        with patch.dict(webhook_module.instances, {"inst": {"meta_token": "tok"}}, clear=True), patch.object(
            webhook_module.auth_svc, "require_instance_access", return_value={}
        ), patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(True, businesses, {"act_1"}, ""),
        ):
            res = webhook_module.get_meta_ads_accounts("inst", _request())
        assert res == {"ok": True, "businesses": businesses}

    def test_get_meta_ads_accounts_erro_meta_retorna_502(self):
        with patch.dict(webhook_module.instances, {"inst": {"meta_token": "tok"}}, clear=True), patch.object(
            webhook_module.auth_svc, "require_instance_access", return_value={}
        ), patch.object(
            webhook_module,
            "get_cached_ad_accounts_tree",
            return_value=(False, [], set(), "http_500"),
        ):
            with pytest.raises(HTTPException) as exc:
                webhook_module.get_meta_ads_accounts("inst", _request())
        assert exc.value.status_code == 502

    def test_get_meta_ads_campaigns_retorna_formato_frontend(self):
        camps = [{"id": "c1", "name": "Camp", "status": "ACTIVE", "effective_status": "ACTIVE", "objective": "LEADS", "daily_budget": 100.0}]
        with patch.dict(webhook_module.instances, {"inst": {"meta_token": "tok", "meta_ad_account_id": "act_1"}}, clear=True), patch.object(
            webhook_module.auth_svc, "require_instance_access", return_value={}
        ), patch.object(
            webhook_module,
            "fetch_account_campaigns",
            return_value=(True, camps, ""),
        ):
            res = webhook_module.get_meta_ads_campaigns("inst", _request(), ad_account="act_1")
        assert res == {"ok": True, "ad_account": "act_1", "campaigns": camps}

    def test_get_meta_ads_campaigns_erro_meta_retorna_502(self):
        with patch.dict(webhook_module.instances, {"inst": {"meta_token": "tok", "meta_ad_account_id": "act_1"}}, clear=True), patch.object(
            webhook_module.auth_svc, "require_instance_access", return_value={}
        ), patch.object(
            webhook_module,
            "fetch_account_campaigns",
            return_value=(False, [], "http_400"),
        ):
            with pytest.raises(HTTPException) as exc:
                webhook_module.get_meta_ads_campaigns("inst", _request(), ad_account="act_1")
        assert exc.value.status_code == 502
