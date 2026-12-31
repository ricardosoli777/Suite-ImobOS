import test from "node:test";
import assert from "node:assert/strict";
import { collectLiveConnections } from "../lib/connections-probe.ts";

function jsonResp(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("todas as 6 conexões retornam healthy com adaptadores e chave Core ativos", async () => {
  const token = "super-secret-status-token-abc";
  const seenAuth = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (init.headers?.Authorization) seenAuth.push({ url: u, auth: init.headers.Authorization });
    if (u === "https://crm.imobos.win/imobos/v1/connections") {
      return jsonResp({
        contract_version: "1.0.0",
        module: "klead",
        whatsapp_evolution: { status: "healthy", configured_count: 1, evolution_reachable: true },
        meta_manual: { status: "healthy", configured_count: 1, has_ad_account: true, has_capi: true },
        zernio_v2: { status: "healthy", configured_count: 1, has_webhook_secret: true },
        ai_providers: { status: "healthy", providers: ["gemini"], configured_count: 1 },
      });
    }
    if (u === "https://ads.imobos.win/api/imobos/v1/health") {
      return jsonResp({ ok: true, service: "madison", status: "ok" });
    }
    if (u === "https://oferta.imobos.win/imobos/v1/connections") {
      return jsonResp({
        status: "healthy",
        sip_webrtc: {
          status: "healthy",
          ari_connected: true,
          sip_domain_configured: true,
          reason: "Asterisk ARI conectado e domínio SIP/WebRTC configurado.",
        },
      });
    }
    if (u === "https://studio.imobos.win/health") {
      return jsonResp({ status: "ok", module: "studio" });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  const res = await collectLiveConnections({
    env: { IMOBOS_STATUS_TOKEN: token },
    fetchImpl,
    rootDomain: "imobos.win",
    neuralConfig: { hasApiKey: true, voice: "Algenib" },
  });

  assert.equal(res.summary.healthy, 6);
  assert.equal(res.summary.degraded, 0);
  assert.equal(res.summary.unavailable, 0);
  assert.equal(res.summary.unconfigured, 0);
  assert.equal(res.connections.length, 6);
  assert.ok(!JSON.stringify(res).includes(token));
  assert.equal(seenAuth.length, 2);
  assert.ok(seenAuth.every((x) => x.auth === `Bearer ${token}`));
});

test("integrações parciais/não configuradas são reportadas com fidelidade", async () => {
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.endsWith("/imobos/v1/connections") && u.includes("crm.")) {
      return jsonResp({
        whatsapp_evolution: { status: "healthy", configured_count: 1, evolution_reachable: true },
        meta_manual: { status: "unconfigured", configured_count: 0, has_ad_account: false, has_capi: false },
        zernio_v2: { status: "degraded", configured_count: 1, has_webhook_secret: false },
        ai_providers: { status: "unconfigured", providers: [], configured_count: 0 },
      });
    }
    if (u.includes("ads.")) return jsonResp({ ok: true, status: "ok" });
    if (u.includes("oferta.")) {
      return jsonResp({
        status: "degraded",
        sip_webrtc: { status: "degraded", ari_connected: false, sip_domain_configured: true, reason: "Asterisk ARI inacessível." },
      });
    }
    if (u.includes("studio.")) return jsonResp({ status: "ok" });
    return jsonResp({}, 404);
  };

  const res = await collectLiveConnections({
    env: { IMOBOS_STATUS_TOKEN: "tok" },
    fetchImpl,
    neuralConfig: { hasApiKey: false },
  });

  const byId = Object.fromEntries(res.connections.map((c) => [c.id, c]));
  assert.equal(byId["whatsapp-evolution"].status, "healthy");
  assert.equal(byId["meta-manual"].status, "unconfigured");
  assert.equal(byId["zernio-v2"].status, "degraded");
  assert.equal(byId["ads-analytics"].status, "healthy");
  assert.equal(byId["sip-webrtc"].status, "degraded");
  assert.equal(byId["suite-ai"].status, "degraded");
});

test("sem IMOBOS_STATUS_TOKEN nunca mascara CRM ou Oferta Ativa como healthy", async () => {
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("ads.")) return jsonResp({ ok: true, status: "ok" });
    if (u.endsWith("/health")) return jsonResp({ status: "ok" });
    return jsonResp({}, 503);
  };

  const res = await collectLiveConnections({
    env: {},
    fetchImpl,
    neuralConfig: { hasApiKey: true },
  });

  const byId = Object.fromEntries(res.connections.map((c) => [c.id, c]));
  assert.equal(byId["whatsapp-evolution"].status, "degraded");
  assert.equal(byId["meta-manual"].status, "degraded");
  assert.equal(byId["zernio-v2"].status, "degraded");
  assert.equal(byId["sip-webrtc"].status, "degraded");
  assert.equal(byId["ads-analytics"].status, "healthy");
  assert.equal(byId["suite-ai"].status, "healthy");
});
