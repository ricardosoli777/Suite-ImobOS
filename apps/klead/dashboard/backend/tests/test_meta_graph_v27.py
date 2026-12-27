"""Contratos de transporte v27 e regressões do batch síncrono de criativos."""

import json
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.parse import parse_qs

import pytest
import requests

from services import meta_graph_service as graph
from services import meta_oauth_service as oauth
from services import meta_service as whatsapp


def response(body, status=200):
    return Mock(status_code=status, json=Mock(return_value=body), text="erro simulado")


def item(body, status=200):
    return {"code": status, "body": json.dumps(body)}


def test_creatives_batch_uses_versioned_gets_and_preserves_response_order():
    body = [item({"id": "101", "creative": {"thumbnail_url": "image"}}),
            item({"id": "202", "creative": {"video_id": "video"}})]
    with patch.object(graph.requests, "post", return_value=response(body)) as post:
        result = graph.fetch_ad_creatives(["101", "202"], "test-token")
    assert result["101"]["creative"]["thumbnail_url"] == "image"
    assert result["202"]["creative"]["video_id"] == "video"
    assert post.call_args.args == ("https://graph.facebook.com/v27.0/",)
    data = post.call_args.kwargs["data"]
    assert data["access_token"] == "test-token"
    batch = json.loads(data["batch"])
    assert [x["method"] for x in batch] == ["GET", "GET"]
    for entry, ad_id in zip(batch, ["101", "202"]):
        path, query = entry["relative_url"].split("?", 1)
        assert path == f"v27.0/{ad_id}"
        assert parse_qs(query) == {"fields": ["id,creative{thumbnail_url,body,title,image_url,object_type,video_id}"]}
        assert "test-token" not in entry["relative_url"]
    assert "ids" not in data


def test_creatives_partial_failure_does_not_discard_successful_ads(caplog):
    body = [item({"error": {"message": "SECRET-RESPONSE"}}, 403),
            item({"id": "2", "creative": {"title": "ok"}}),
            {"code": 200, "body": "invalid-json"}, None,
            item([]), item({"creative": None})]
    with patch.object(graph.requests, "post", return_value=response(body)):
        result = graph.fetch_ad_creatives(["1", "2", "3", "4", "5", "6"], "token")
    assert list(result) == ["2"]
    assert "SECRET-RESPONSE" not in caplog.text


@pytest.mark.parametrize("body,status", [({"error": {}}, 400), ({"data": []}, 200), (None, 200)])
def test_creatives_invalid_batch_keeps_metrics_available(body, status):
    with patch.object(graph.requests, "post", return_value=response(body, status)):
        assert graph.fetch_ad_creatives(["1"], "token") == {}


@pytest.mark.parametrize("failure", [requests.Timeout("SECRET-TOKEN"), ValueError("SECRET-TOKEN")])
def test_creatives_transport_failures_do_not_leak_tokens(failure, caplog):
    with patch.object(graph.requests, "post", side_effect=failure):
        assert graph.fetch_ad_creatives(["1"], "token") == {}
    assert "SECRET-TOKEN" not in caplog.text


def test_creatives_caps_batch_at_50_and_removes_duplicates():
    with patch.object(graph.requests, "post", return_value=response([])) as post:
        graph.fetch_ad_creatives(["1", "1", *map(str, range(2, 80))], "token")
    assert len(json.loads(post.call_args.kwargs["data"]["batch"])) == 50


@pytest.mark.parametrize("ids,token", [([], "token"), (["1"], ""), (["", None], "token")])
def test_creatives_missing_inputs_do_not_make_requests(ids, token):
    with patch.object(graph.requests, "post") as post:
        assert graph.fetch_ad_creatives(ids, token) == {}
    post.assert_not_called()


@pytest.mark.parametrize("template", ["", "approved-template"])
def test_whatsapp_v27_preserves_text_and_template_payloads(template):
    with patch.object(whatsapp.requests, "post", return_value=response({"messages": [{"id": "wamid.1"}]})) as post:
        assert whatsapp.send_whatsapp_message_meta("phone", "token", "hello", to="5511999990001", template_name=template) == (True, "")
    assert post.call_args.args == ("https://graph.facebook.com/v27.0/phone/messages",)
    payload = post.call_args.kwargs["json"]
    assert payload["to"] == "+5511999990001"
    if template:
        assert payload["template"]["name"] == template
        assert payload["template"]["components"][0]["parameters"] == [{"type": "text", "text": "hello"}]
    else:
        assert payload["text"] == {"body": "hello"}


def test_whatsapp_media_v27_uploads_then_sends_same_media_id():
    with patch.object(whatsapp.requests, "post", side_effect=[response({"id": "media-1"}), response({})]) as post:
        assert whatsapp.send_whatsapp_media_meta("phone", "token", "5511999990001", b"image", "image/png", "img.png") == (True, "")
    assert [c.args[0] for c in post.call_args_list] == ["https://graph.facebook.com/v27.0/phone/media", "https://graph.facebook.com/v27.0/phone/messages"]
    assert post.call_args.kwargs["json"]["image"]["id"] == "media-1"


def test_oauth_v27_preserves_authorization_and_form_discovery():
    url = oauth.build_authorize_url("app", "https://example.com/callback", "state")
    assert url.startswith("https://www.facebook.com/v27.0/dialog/oauth?")
    assert parse_qs(url.split("?", 1)[1])["scope"] == [",".join(oauth.REQUIRED_SCOPES)]
    with patch.object(oauth.requests, "get", return_value=response({"data": [{"id": "form"}]})) as get:
        assert oauth.list_lead_forms("page", "page-token")["data"] == [{"id": "form"}]
    assert get.call_args.args == ("https://graph.facebook.com/v27.0/page/leadgen_forms",)
    assert get.call_args.kwargs["params"]["fields"] == "id,name,status"
    assert get.call_args.kwargs["params"]["access_token"] == "page-token"


def test_lead_fetch_and_subscription_fallback_use_v27():
    import main as m
    lead = {"id": "lead", "field_data": [{"name": "phone_number", "values": ["5511999990001"]}]}
    with patch.object(m.requests, "get", return_value=response(lead)) as get:
        assert m._fetch_meta_lead_details("lead", "page-token") == lead
    assert get.call_args.args == ("https://graph.facebook.com/v27.0/lead",)
    with patch.object(m.requests, "post", side_effect=[response({"error": {}}, 400), response({"success": True})]) as post, patch.object(m.requests, "get", return_value=response({"data": [{"id": "page", "access_token": "resolved-page-token"}]})) as get:
        assert m._subscribe_meta_page_leadgen("user-token", "page") == {"ok": True}
    assert get.call_args.args == ("https://graph.facebook.com/v27.0/me/accounts",)
    assert all(c.args[0] == "https://graph.facebook.com/v27.0/page/subscribed_apps" for c in post.call_args_list)
    assert post.call_args.kwargs["data"] == {"subscribed_fields": "leadgen", "access_token": "resolved-page-token"}


def test_capi_v27_keeps_event_payload_and_test_code():
    from services import meta_capi_service as capi
    payload = {"data": [{"event_name": "Lead", "event_id": "stable-id"}], "test_event_code": "TEST123"}
    with patch.object(capi, "preview_meta_capi_event", return_value=(True, payload, "")), patch.object(capi, "_resolve_capi_credentials", return_value=("pixel", "token", "manual")), patch.object(capi, "_append_audit"), patch.object(capi.requests, "post", return_value=response({"events_received": 1})) as post:
        assert capi.send_meta_capi_event({"id": "instance"}, {}, origem="meta-forms") == (True, "")
    assert post.call_args.args == ("https://graph.facebook.com/v27.0/pixel/events",)
    assert post.call_args.kwargs["json"] == payload


@pytest.mark.parametrize("batch_body", [[item({"id": "ad", "creative": {"thumbnail_url": "thumb", "body": "body", "title": "title", "object_type": "PHOTO"}})], [item({"error": {}}, 403)]])
def test_ads_dashboard_preserves_metrics_when_creative_fails(batch_body):
    import routers.webhook as webhook
    metrics = {"data": [{"ad_id": "ad", "ad_name": "Ad", "impressions": "100", "clicks": "10", "spend": "20", "actions": [{"action_type": "lead", "value": "2"}]}]}
    with patch.dict(webhook.instances, {"inst": {}}, clear=True), patch.object(webhook.auth_svc, "require_instance_access", return_value={}), patch.object(webhook, "_resolve_ads_account_and_token", return_value=("act_1", "token")), patch.object(webhook.requests, "get", return_value=response(metrics)) as get, patch.object(graph.requests, "post", return_value=response(batch_body)):
        result = webhook.get_meta_ads_by_ad("inst", SimpleNamespace())
    assert get.call_args.args == ("https://graph.facebook.com/v27.0/act_1/insights",)
    assert result["total_spend"] == 20
    assert result["total_leads"] == 2
    assert result["avg_cpl"] == 10
    ad = result["ads"][0]
    if batch_body[0]["code"] == 200:
        assert (ad["thumbnail_url"], ad["creative_body"], ad["creative_title"], ad["creative_type"]) == ("thumb", "body", "title", "image")
    else:
        assert ad["thumbnail_url"] is None
        assert ad["creative_type"] == "unknown"
