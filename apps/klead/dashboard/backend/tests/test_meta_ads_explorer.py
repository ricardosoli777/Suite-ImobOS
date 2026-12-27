"""
Testes do explorador de Meta Ads — _resolve_ads_account_and_token (somente modo manual, ADR-021).

Garante que requisições para ad_account diferente de meta_ad_account_id da instância
sejam bloqueadas com 403 para evitar vazamento cross-tenant.
"""

import os
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

os.environ.setdefault("DASHBOARD_SECRET", "a" * 64)
os.environ.setdefault("WEBHOOK_SECRET", "b" * 64)

sys.path.insert(0, str(Path(__file__).parent.parent))

import routers.webhook as webhook_module


def _request():
    return SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))


class TestResolveAdsAccountAndToken:
    def test_conta_diferente_da_propria_e_bloqueado(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        with pytest.raises(HTTPException) as exc:
            webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_999")
        assert exc.value.status_code == 403

    def test_pedindo_a_propria_conta_funciona(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "act_111")
        assert account == "act_111"
        assert token == "manual-token-inst-a"

    def test_sem_conta_pedida_usa_a_propria(self):
        inst = {"meta_ad_account_id": "act_111", "meta_token": "manual-token-inst-a"}
        account, token = webhook_module._resolve_ads_account_and_token(_request(), "inst-a", inst, "")
        assert account == "act_111"
        assert token == "manual-token-inst-a"
