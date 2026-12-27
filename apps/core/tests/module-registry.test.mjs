import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const coreRoot = path.dirname(__dirname);
const repoRoot = path.dirname(path.dirname(coreRoot));

const metadata = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "packages/design-system/metadata.json"), "utf8")
);
const registrySource = fs.readFileSync(path.join(coreRoot, "lib/module-registry.ts"), "utf8");

test("ordem oficial de navegação em module-registry.ts espelha metadata.json", () => {
  const navBlock = registrySource.match(/export const SUITE_NAVIGATION[\s\S]*?\n\]\);/)?.[0] ?? "";
  const expectedIds = metadata.navigation.map((n) => n.id);
  const expectedLabels = metadata.navigation.map((n) => n.label);

  const actualIds = [...navBlock.matchAll(/id:\s*"([^"]+)",\s*\r?\n\s*label:/g)].map((m) => m[1]);
  const actualLabels = [...navBlock.matchAll(/id:\s*"[^"]+",\s*\r?\n\s*label:\s*"([^"]+)"/g)].map(
    (m) => m[1]
  );

  assert.deepEqual(actualIds, expectedIds);
  assert.deepEqual(actualLabels, expectedLabels);
});

test("todos os módulos e referências usam estado explícito unverified (sem métricas fictícias)", () => {
  const navBlock = registrySource.match(/export const SUITE_NAVIGATION[\s\S]*?\n\]\);/)?.[0] ?? "";
  const connBlock = registrySource.match(/export const CONNECTION_REFERENCES[\s\S]*?\n\]\);/)?.[0] ?? "";
  assert.equal((navBlock.match(/healthStatus:\s*"unverified"/g) || []).length, 8);
  assert.equal((connBlock.match(/status:\s*"unverified"/g) || []).length, 6);
  assert.doesNotMatch(registrySource, /totalLeads|revenue|spend|uptimePercent/i);
});

test("nenhum iframe permanente ou hash divergente no Core", () => {
  const pageFiles = [
    "app/page.tsx",
    "app/connections/page.tsx",
    "app/settings/page.tsx",
    "components/SuiteShell.tsx",
  ];
  for (const rel of pageFiles) {
    const content = fs.readFileSync(path.join(coreRoot, rel), "utf8");
    assert.doesNotMatch(content, /<iframe\b/i, `${rel} não deve usar iframe`);
  }
  assert.ok(registrySource.includes(metadata.sourceSha256));
});

test("domínio padrão oficial imobos.win gera URLs exatas dos 5 módulos (ADR-022)", () => {
  assert.match(registrySource, /"imobos\.win"/);
  const expectedUrls = [
    "https://studio.imobos.win/",
    "https://ads.imobos.win/",
    "https://dmflow.imobos.win/",
    "https://crm.imobos.win/",
    "https://oferta.imobos.win/",
  ];
  const actualUrls = metadata.navigation
    .filter((item) => item.category === "module")
    .map((item) => item.url);
  assert.deepEqual(actualUrls, expectedUrls);
});
