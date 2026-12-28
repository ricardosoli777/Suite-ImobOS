import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../..");
const dmflowRoot = path.join(repoRoot, "apps", "dmflow");

function read(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("contrato ai-catalog-v1 está alinhado com DMFlow (Gemini principal, 3 provedores, sem teto)", () => {
  const contract = JSON.parse(read("infrastructure/contracts/ai-catalog-v1.json"));
  assert.equal(contract.primaryProvider, "gemini");
  assert.equal(contract.maxModelsCap, null);
  const coreModels = read("apps/dmflow/packages/flow-core/src/ai-models.ts");
  assert.match(coreModels, /DEFAULT_AI_PROVIDER\s*:\s*AIProvider\s*=\s*"gemini"/);
  assert.match(coreModels, /AI_PROVIDERS\s*=\s*\["gemini",\s*"openai",\s*"anthropic"\]/);
  assert.match(coreModels, /export function isValidModelId/);
});

test("Resend removido de env.ts, email.ts, .env.example e docker-stack.yml", () => {
  const files = [
    "apps/dmflow/backend/src/env.ts",
    "apps/dmflow/backend/src/lib/email.ts",
    "apps/dmflow/.env.example",
    "apps/dmflow/infra/docker-stack.yml",
  ];
  for (const rel of files) {
    const content = read(rel);
    assert.doesNotMatch(content, /RESEND_API_KEY/, `${rel} ainda referencia RESEND_API_KEY`);
    assert.doesNotMatch(content, /api\.resend\.com/, `${rel} ainda referencia api.resend.com`);
  }
  const email = read("apps/dmflow/backend/src/lib/email.ts");
  assert.match(email, /smtp\.gmail\.com/);
  assert.match(email, /GMAIL_USER/);
  assert.match(email, /GMAIL_APP_PASSWORD/);
});

test("flow-ai-provider.ts e flow-generation.ts não possuem barreira nominal estática AI_MODELS", () => {
  const provider = read("apps/dmflow/backend/src/lib/flow-ai-provider.ts");
  const generation = read("apps/dmflow/backend/src/lib/flow-generation.ts");
  assert.doesNotMatch(provider, /AI_MODELS\[provider\]\.filter/);
  assert.doesNotMatch(provider, /AI_MODELS\[provider\]\s*as readonly string\[\]\)\.includes/);
  assert.doesNotMatch(generation, /AI_MODELS\[request\.provider\]\s*as readonly string\[\]\)\.includes/);
  assert.match(provider, /pageToken/);
  assert.match(provider, /after_id/);
  assert.match(provider, /has_more/);
  assert.match(provider, /pagination_loop_detected/);
  assert.match(provider, /pagination_interrupted_partial/);
  assert.match(provider, /createHash\("sha256"\)/);
  assert.match(provider, /invalid_or_revoked_key/);
  assert.match(provider, /rate_limited_or_quota_exceeded/);
  assert.match(provider, /empty_catalog/);
  assert.match(provider, /model_retired_or_unavailable|nonLlm/);
});

test("auth.ts preserva cadastro em falha SMTP, AuthSession/jti e no-store", () => {
  const auth = read("apps/dmflow/backend/src/routes/auth.ts");
  assert.match(auth, /prisma\.authSession\.create/);
  assert.match(auth, /jti:\s*session\.id/);
  assert.match(auth, /Cadastro preservado/);
  assert.match(auth, /Cache-Control",\s*"no-store"/);
});

test("ai-flow-creator.tsx usa Gemini como padrão e exibe catálogo dinâmico sem teto fixo", () => {
  const ui = read("apps/dmflow/frontend/components/flow-editor/ai-flow-creator.tsx");
  assert.match(ui, /DEFAULT_AI_PROVIDER/);
  assert.match(ui, /catalog\.items\.filter/);
  assert.match(ui, /forceRefresh:\s*true/);
  assert.doesNotMatch(ui, /Quatro modelos recentes/);
});

test("apps/dmflow não contém node_modules, .next ou dist", () => {
  const forbidden = [
    path.join(dmflowRoot, "node_modules"),
    path.join(dmflowRoot, "backend", "node_modules"),
    path.join(dmflowRoot, "frontend", "node_modules"),
    path.join(dmflowRoot, "frontend", ".next"),
  ];
  for (const dir of forbidden) {
    assert.equal(fs.existsSync(dir), false, `Diretório não permitido encontrado: ${dir}`);
  }
});
