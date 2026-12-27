#!/usr/bin/env node
/**
 * Sincronizador determinístico do Design System v0.2 para os 6 módulos da suíte imobOS.
 * Gera arquivos `imobos-theme.css` autocontidos (tokens.css + adapters/<mod>.css),
 * preservando o build e contêiner independentes de cada aplicativo.
 * Zero dependências externas — usa apenas módulos nativos do Node.js.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(__dirname);
const repoRoot = dirname(dirname(pkgRoot));

const rawTokensBuf = readFileSync(join(pkgRoot, "tokens.json"));
const sourceSha256 = createHash("sha256").update(rawTokensBuf).digest("hex");
const tokens = JSON.parse(rawTokensBuf.toString("utf8"));
const version = String(tokens.version);

const tokensCss = readFileSync(join(pkgRoot, "tokens.css"), "utf8").replace(/\r\n/g, "\n").trim();

const TARGETS = [
  { id: "studio", adapter: "adapters/studio.css", dest: "apps/studio/interface/publico/imobos-theme.css" },
  { id: "madison", adapter: "adapters/madison.css", dest: "apps/madison/apps/web/app/imobos-theme.css" },
  { id: "dmflow", adapter: "adapters/dmflow.css", dest: "apps/dmflow/frontend/app/imobos-theme.css" },
  { id: "klead", adapter: "adapters/klead.css", dest: "apps/klead/dashboard/frontend/app/imobos-theme.css" },
  { id: "oferta-ativa", adapter: "adapters/oferta-ativa.css", dest: "apps/oferta-ativa/frontend/styles/imobos-theme.css" },
  { id: "core", adapter: "adapters/core.css", dest: "apps/core/app/imobos-theme.css" },
];

for (const target of TARGETS) {
  const adapterCss = readFileSync(join(pkgRoot, target.adapter), "utf8").replace(/\r\n/g, "\n").trim();
  const outPath = join(repoRoot, target.dest);
  mkdirSync(dirname(outPath), { recursive: true });
  const banner = [
    "/*",
    ` * imobOS Design System — tema sincronizado para ${target.id}`,
    ` * Versão canônica: ${version}`,
    ` * Fonte: packages/design-system/tokens.json (SHA-256: ${sourceSha256})`,
    " * Arquivo gerado por `node packages/design-system/scripts/sync-apps.mjs`. Não edite manualmente.",
    " */",
    "",
  ].join("\n");
  const content = `${banner}\n${tokensCss}\n\n${adapterCss}\n`;
  writeFileSync(outPath, content, "utf8");
  console.log(`SYNC OK ${target.id} -> ${target.dest}`);
}
