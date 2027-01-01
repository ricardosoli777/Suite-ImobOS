import test from "node:test";
import assert from "node:assert/strict";
import {
  collectExecutiveBriefing,
  fetchAdsSummary,
  fetchContentSummary,
  fetchLeadsSummary,
  fetchYouTubeSummary,
  formatBriefingForWhatsApp,
} from "../lib/operational-probe.ts";
import { createDmflowFlowDraft } from "../lib/mobo-actions.ts";

test("sem IMOBOS_STATUS_TOKEN degrada graciosamente sem vazar erro interno", async () => {
  const res = await fetchLeadsSummary({ hours: 24 }, { env: {}, rootDomain: "imobos.win" });
  assert.equal(res.ok, false);
  assert.equal(res.disponivel, false);
  assert.match(res.error ?? "", /IMOBOS_STATUS_TOKEN/);
});

test("collectExecutiveBriefing consolida leads, melhor anúncio e turnos do Studio com alertas proativos", async () => {
  const token = "segredo-bearer-teste";
  const fakeFetch = async (url, init) => {
    const u = String(url);
    assert.equal(init?.headers?.Authorization, `Bearer ${token}`);
    if (u.includes("/imobos/v1/leads-summary")) {
      return new Response(
        JSON.stringify({ novos_hoje: 3, novos_periodo: 5, sem_atribuicao_periodo: 2, hours: 24, total_leads: 40 }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("/imobos/v1/ads-summary")) {
      return new Response(
        JSON.stringify({
          configurado: true,
          disponivel: true,
          melhor_anuncio: { ad_name: "Reel Torre Sul", leads: 7, cpl: 14.5, sem_leads_ainda: false },
          pior_anuncio_alerta: { ad_name: "Video Antigo", spend: 62.0, motivo: "spend_sem_lead" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("/imobos/v1/content-summary")) {
      return new Response(
        JSON.stringify({
          conectado_instagram: true,
          conta_instagram: "oricasoares",
          hoje: {
            por_turno: {
              manha: { publicados: 1, agendados: 0, rascunhos: 0, erros: 0 },
              tarde: { publicados: 0, agendados: 1, rascunhos: 0, erros: 0 },
              noite: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0 },
            },
          },
          alertas: ["Há 1 rascunho(s) do Instagram aguardando aprovação."],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("not found", { status: 404 });
  };

  const b = await collectExecutiveBriefing(
    { hours: 24, datePreset: "last_7d", sync: true, turno: "tarde" },
    { env: { IMOBOS_STATUS_TOKEN: token }, fetchImpl: fakeFetch, rootDomain: "imobos.win" }
  );

  assert.equal(b.ok, true);
  assert.equal(b.turno, "tarde");
  assert.equal(JSON.stringify(b).includes(token), false);
  assert.ok(b.alertas_proativos.some((a) => a.module === "crm" && a.severity === "high"));
  assert.ok(b.alertas_proativos.some((a) => a.module === "ads" && /Reel Torre Sul/.test(a.text)));
  assert.ok(b.alertas_proativos.some((a) => a.module === "ads" && /Video Antigo/.test(a.text)));
  assert.ok(b.alertas_proativos.some((a) => a.module === "studio" && /rascunho/.test(a.text)));
  assert.match(b.resumo_falado, /3 lead\(s\) novo\(s\) hoje/);
  assert.match(b.resumo_falado, /Reel Torre Sul/);
  assert.match(b.resumo_falado, /turno da tarde/);
  assert.equal(b.relatorio_turno.programado.instagram_agendados, 1);

  const wa = formatBriefingForWhatsApp(b);
  assert.match(wa, /imobOS · Relatório Executivo/);
  assert.equal(wa.includes(token), false);
});

test("fetchAdsSummary, fetchContentSummary e fetchYouTubeSummary tratam HTTP 500 sem lançar exceção", async () => {
  const badFetch = async () => new Response("boom", { status: 500 });
  const ads = await fetchAdsSummary({}, { env: { IMOBOS_STATUS_TOKEN: "t" }, fetchImpl: badFetch, rootDomain: "imobos.win" });
  const cnt = await fetchContentSummary({}, { env: { IMOBOS_STATUS_TOKEN: "t" }, fetchImpl: badFetch, rootDomain: "imobos.win" });
  const yt = await fetchYouTubeSummary({ env: { IMOBOS_STATUS_TOKEN: "t" }, fetchImpl: badFetch, rootDomain: "imobos.win" });
  assert.equal(ads.ok, false);
  assert.equal(cnt.ok, false);
  assert.equal(yt.ok, false);
});

test("createDmflowFlowDraft chama /api/imobos/v1/flow-drafts e sanitiza campos opcionais", async () => {
  const token = "tok-dmflow-teste";
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method, auth: init?.headers?.Authorization, body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify({ ok: true, id: "flw_1", state: "draft" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };

  const r1 = await createDmflowFlowDraft(
    {
      nome: " Fluxo Teste ",
      mensagem_abertura: " Olá! Como posso ajudar? ",
      palavra_chave: "  ",
      campo_captura: "Orçamento do Cliente",
      mensagem_final: "",
      link_url: "imobos.win/imovel",
    },
    { env: { IMOBOS_STATUS_TOKEN: token }, fetchImpl: fakeFetch, rootDomain: "imobos.win" }
  );
  assert.equal(r1.ok, true);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url, "https://dmflow.imobos.win/api/imobos/v1/flow-drafts");
  assert.equal(calls[0].auth, `Bearer ${token}`);
  assert.deepEqual(calls[0].body, {
    nome: "Fluxo Teste",
    mensagem_abertura: "Olá! Como posso ajudar?",
    campo_captura: "Orcamento_do_Cliente",
    link_url: "https://imobos.win/imovel",
  });

  await createDmflowFlowDraft(
    {
      nome: "Fluxo Link HTTP",
      mensagem_abertura: "Oi",
      link_url: "http://invalido",
    },
    { env: { IMOBOS_STATUS_TOKEN: token }, fetchImpl: fakeFetch, rootDomain: "imobos.win" }
  );
  assert.equal("link_url" in calls[1].body, false);
});
