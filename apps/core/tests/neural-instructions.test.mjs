import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NEURAL_FUNCTION_DECLARATIONS,
  buildOpenModuleObservation,
  resolveCoreSectionNav,
  resolveModuleSubroute,
} from "../lib/neural-routes.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const coreRoot = path.dirname(__dirname);
const neuralConfigSource = fs.readFileSync(path.join(coreRoot, "lib/neural-config.ts"), "utf8");
const commandCenterSource = fs.readFileSync(path.join(coreRoot, "components/NeuralCommandCenter.tsx"), "utf8");

test("NEURAL_SYSTEM_INSTRUCTION cobre persona Mobo para Ricardo (senhor), memória e consultas reais", () => {
  assert.match(neuralConfigSource, /Você é o Mobo/);
  assert.match(neuralConfigSource, /Ricardo/);
  assert.match(neuralConfigSource, /senhor/);
  assert.match(neuralConfigSource, /NUNCA comece conversas se apresentando/);
  assert.match(neuralConfigSource, /estou pronto/);
  assert.match(neuralConfigSource, /O que precisa/);
  assert.match(neuralConfigSource, /português do Brasil \(pt-BR\)/);
  assert.match(neuralConfigSource, /registrar_aprendizado/);
  assert.match(neuralConfigSource, /remover_aprendizado/);
  assert.match(neuralConfigSource, /consultar_leads_novos/);
  assert.match(neuralConfigSource, /consultar_desempenho_anuncios/);
  assert.match(neuralConfigSource, /consultar_publicacoes_conteudo/);
  assert.match(neuralConfigSource, /consultar_briefing_executivo/);
  assert.match(neuralConfigSource, /consultar_youtube/);
  assert.match(neuralConfigSource, /criar_criativo_studio/);
  assert.match(neuralConfigSource, /gerenciar_radar_studio/);
  assert.match(neuralConfigSource, /aprovar_ou_agendar_post/);
  assert.match(neuralConfigSource, /criar_rascunho_fluxo_dmflow/);
  assert.match(neuralConfigSource, /propor_acao_madison/);
  assert.match(neuralConfigSource, /enviar_resumo_whatsapp/);
  assert.match(neuralConfigSource, /relatório de hoje/);
  assert.match(neuralConfigSource, /TUDO o que está programado/);
  assert.match(neuralConfigSource, /dmflow/);
  assert.match(neuralConfigSource, /aprovação humana/);
  assert.match(neuralConfigSource, /nova aba separada/);
  assert.match(neuralConfigSource, /Nunca diga que o fluxo já está ativo/);
  assert.match(neuralConfigSource, /consultar_status_suite/);
  assert.match(neuralConfigSource, /consultar_fonte_dados/);
});

test("resolveModuleSubroute e resolveCoreSectionNav retornam caminhos verificados (incluindo Studio)", () => {
  assert.equal(resolveModuleSubroute("dmflow", "fluxos"), "flows");
  assert.equal(resolveModuleSubroute("dmflow", "gatilhos"), "triggers");
  assert.equal(resolveModuleSubroute("dmflow", "inbox"), "inbox");
  assert.equal(resolveModuleSubroute("ads", "regras"), "rules");
  assert.equal(resolveModuleSubroute("ads", "chat"), "chat");
  assert.equal(resolveModuleSubroute("ads", "contas_anuncio"), "ad-accounts");
  assert.equal(resolveModuleSubroute("ads", "cerebro"), "brain");
  assert.equal(resolveModuleSubroute("klead", "roleta"), "roleta");
  assert.equal(resolveModuleSubroute("klead", "supervisao"), "supervisao");
  assert.equal(resolveModuleSubroute("klead", "fontes_de_dados"), "settings/meta");
  assert.equal(resolveModuleSubroute("studio", "instagram"), "#instagram");
  assert.equal(resolveModuleSubroute("studio", "radar"), "#radar");
  assert.equal(resolveModuleSubroute("studio", "youtube"), "#youtube");
  assert.equal(resolveModuleSubroute("studio", "gdrive"), "#gdrive");
  assert.deepEqual(resolveCoreSectionNav("core", "conexoes"), {
    navId: "connections",
    internalPath: "/connections",
  });
  assert.deepEqual(resolveCoreSectionNav("core", "configuracoes"), {
    navId: "settings",
    internalPath: "/settings",
  });
});

test("NEURAL_FUNCTION_DECLARATIONS inclui novas seções e ferramentas operacionais ao vivo", () => {
  const abrir = NEURAL_FUNCTION_DECLARATIONS.find((fn) => fn.name === "abrir_modulo");
  assert.ok(abrir);
  const secoes = abrir.parameters.properties.secao.enum;
  for (const esperada of ["fluxos", "gatilhos", "regras", "chat", "contas_anuncio", "roleta", "instagram", "radar", "youtube", "gdrive", "conexoes", "configuracoes"]) {
    assert.ok(secoes.includes(esperada), `seção ausente no enum: ${esperada}`);
  }
  for (const tool of [
    "consultar_leads_novos",
    "consultar_desempenho_anuncios",
    "consultar_publicacoes_conteudo",
    "consultar_briefing_executivo",
    "consultar_youtube",
    "criar_criativo_studio",
    "gerenciar_radar_studio",
    "aprovar_ou_agendar_post",
    "criar_rascunho_fluxo_dmflow",
    "propor_acao_madison",
    "enviar_resumo_whatsapp",
    "registrar_aprendizado",
    "remover_aprendizado",
  ]) {
    assert.ok(NEURAL_FUNCTION_DECLARATIONS.some((fn) => fn.name === tool), `ferramenta ausente: ${tool}`);
  }
});

test("buildOpenModuleObservation usa Mobo e orienta uso de criar_rascunho_fluxo_dmflow", () => {
  const obs = buildOpenModuleObservation("dmflow", "fluxos", true);
  assert.match(obs, /criar_rascunho_fluxo_dmflow/);
  assert.match(obs, /draft/);
  const obsBlocked = buildOpenModuleObservation("dmflow", "fluxos", false);
  assert.match(obsBlocked, /bloqueou a nova aba/);
});

test("NeuralCommandCenter removeu o botão Testar com microfone e a faixa neural-alerts-strip", () => {
  assert.equal(commandCenterSource.includes("Testar com microfone"), false);
  assert.equal(commandCenterSource.includes("startMicPreview"), false);
  assert.equal(commandCenterSource.includes("neural-alerts-strip"), false);
  assert.equal(commandCenterSource.includes("proactiveAlerts"), false);
});

test("NeuralCommandCenter aplica fundo discreto Japão samurai (mobo_edo_bg.jpg) e halo celestial", () => {
  assert.match(commandCenterSource, /neural-bg-scene/);
  assert.match(commandCenterSource, /neural-halo/);
  assert.ok(fs.existsSync(path.join(coreRoot, "public/mobo_edo_bg.jpg")));
});
