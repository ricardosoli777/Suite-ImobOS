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

test("NEURAL_SYSTEM_INSTRUCTION cobre postura humanizada para Ricardo (senhor), memória, DMFlow /flows e Madison", () => {
  assert.match(neuralConfigSource, /Ricardo/);
  assert.match(neuralConfigSource, /senhor/);
  assert.match(neuralConfigSource, /NUNCA comece conversas se apresentando/);
  assert.match(neuralConfigSource, /estou pronto/);
  assert.match(neuralConfigSource, /O que precisa/);
  assert.match(neuralConfigSource, /português do Brasil \(pt-BR\)/);
  assert.match(neuralConfigSource, /registrar_aprendizado/);
  assert.match(neuralConfigSource, /remover_aprendizado/);
  assert.match(neuralConfigSource, /\/flows/);
  assert.match(neuralConfigSource, /dmflow/);
  assert.match(neuralConfigSource, /aprovação humana/);
  assert.match(neuralConfigSource, /nova aba separada/);
  assert.match(neuralConfigSource, /nunca diga que já criou o fluxo/);
  assert.match(neuralConfigSource, /consultar_status_suite/);
  assert.match(neuralConfigSource, /consultar_fonte_dados/);
});

test("resolveModuleSubroute e resolveCoreSectionNav retornam caminhos verificados", () => {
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
  assert.deepEqual(resolveCoreSectionNav("core", "conexoes"), {
    navId: "connections",
    internalPath: "/connections",
  });
  assert.deepEqual(resolveCoreSectionNav("core", "configuracoes"), {
    navId: "settings",
    internalPath: "/settings",
  });
});

test("NEURAL_FUNCTION_DECLARATIONS inclui novas seções no enum de abrir_modulo", () => {
  const abrir = NEURAL_FUNCTION_DECLARATIONS.find((fn) => fn.name === "abrir_modulo");
  assert.ok(abrir);
  const secoes = abrir.parameters.properties.secao.enum;
  for (const esperada of ["fluxos", "gatilhos", "regras", "chat", "contas_anuncio", "roleta", "conexoes", "configuracoes"]) {
    assert.ok(secoes.includes(esperada), `seção ausente no enum: ${esperada}`);
  }
  const registrar = NEURAL_FUNCTION_DECLARATIONS.find((fn) => fn.name === "registrar_aprendizado");
  const remover = NEURAL_FUNCTION_DECLARATIONS.find((fn) => fn.name === "remover_aprendizado");
  assert.ok(registrar);
  assert.ok(remover);
  assert.deepEqual(registrar.parameters.required, ["fato", "categoria"]);
  assert.deepEqual(remover.parameters.required, ["termo"]);
});

test("buildOpenModuleObservation avisa sobre Criador por IA e ausência de escrita direta no DMFlow", () => {
  const obs = buildOpenModuleObservation("dmflow", "fluxos", true);
  assert.match(obs, /Criador com IA|Criar com IA/);
  assert.match(obs, /não cria fluxos diretamente/);
  const obsBlocked = buildOpenModuleObservation("dmflow", "fluxos", false);
  assert.match(obsBlocked, /bloqueou a nova aba/);
  assert.match(obsBlocked, /não cria fluxos diretamente/);
});
