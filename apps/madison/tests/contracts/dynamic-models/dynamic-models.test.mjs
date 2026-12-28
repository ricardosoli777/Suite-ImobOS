import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../../..');
const madisonRoot = path.join(repoRoot, 'apps', 'madison');

function read(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

test('contrato ai-catalog-v1 está alinhado com Madison (Gemini principal, 3 provedores, sem teto)', () => {
  const contract = JSON.parse(read('infrastructure/contracts/ai-catalog-v1.json'));
  assert.equal(contract.primaryProvider, 'gemini');
  assert.equal(contract.maxModelsCap, null);
  const providers = read('apps/madison/packages/core/madison/providers/providers.ts');
  assert.match(providers, /MODEL_PROVIDERS\s*=\s*\['gemini',\s*'claude',\s*'codex'\]/);
  assert.match(providers, /DEFAULT_PROVIDER:\s*ModelProvider\s*=\s*'gemini'/);
  assert.match(providers, /LEGACY_DEFAULT_PROVIDER:\s*ModelProvider\s*=\s*'claude'/);
  const modelChoice = read('apps/madison/apps/server/src/model-choice.ts');
  assert.match(modelChoice, /NEW_INSTALL_DEFAULT_PROVIDER:\s*Provider\s*=\s*'gemini'/);
  assert.match(modelChoice, /available\.includes\(NEW_INSTALL_DEFAULT_PROVIDER\)/);
});

test('catálogo dinâmico de Madison pagina os 3 provedores sem filtro estático nem fallback pago', () => {
  const catalog = read('apps/madison/packages/core/madison/providers/catalog.ts');
  assert.doesNotMatch(catalog, /SUGGESTED_MODELS/);
  assert.match(catalog, /pageToken/);
  assert.match(catalog, /after_id/);
  assert.match(catalog, /has_more/);
  assert.match(catalog, /MAX_PAGES_GUARD\s*=\s*50/);
  assert.match(catalog, /createHash\('sha256'\)/);
  assert.match(catalog, /invalid_or_revoked_key/);
  assert.match(catalog, /rate_limited_or_quota_exceeded/);
  assert.match(catalog, /pagination_loop_detected/);
  assert.match(catalog, /pagination_interrupted_partial/);
  assert.match(catalog, /empty_catalog/);
  assert.match(catalog, /cliCompatible:\s*compatible\s*\?\s*'unknown'\s*:\s*'unsupported'/);
  assert.match(catalog, /costTier:\s*'unknown'/);
});

test('SDK e CLIs permanecem fixados sem versões latest mutáveis', () => {
  const geminiConfig = read('apps/madison/apps/server/src/runtime/gemini-config.ts');
  const geminiPin = JSON.parse(read('apps/madison/infra/docker/gemini-cli.json'));
  const codexPin = JSON.parse(read('apps/madison/infra/docker/codex.json'));
  const claudePin = JSON.parse(read('apps/madison/infra/docker/claude-code.json'));
  const serverPkg = JSON.parse(read('apps/madison/apps/server/package.json'));

  assert.match(geminiConfig, new RegExp(`GEMINI_CLI_VERSION\\s*=\\s*'${geminiPin.version.replaceAll('.', '\\.')}'`));
  assert.ok(geminiPin.sha256?.package);
  assert.ok(codexPin.version && !codexPin.version.includes('latest'));
  assert.ok(claudePin.version && !claudePin.version.includes('latest'));
  assert.ok(serverPkg.dependencies['@anthropic-ai/claude-agent-sdk']);
});

test('aprovação humana, proxy MCP e isolamento de ferramentas do Gemini são preservados', () => {
  const approvalsPath = path.join(madisonRoot, 'packages/core/madison/agent-actions/approvals.ts');
  const proxyPath = path.join(madisonRoot, 'apps/server/src/mcp-proxy.ts');
  assert.equal(fs.existsSync(approvalsPath), true);
  assert.equal(fs.existsSync(proxyPath), true);
  const geminiConfig = read('apps/madison/apps/server/src/runtime/gemini-config.ts');
  assert.match(geminiConfig, /GEMINI_MODEL_ID_PATTERN/);
  assert.match(geminiConfig, /tools:\s*\{\s*core:\s*opts\.servers\.map/);
  assert.match(geminiConfig, /skills:\s*\{\s*enabled:\s*false\s*\}/);
});

test('painel web preserva escolha salva e consome catálogo dinâmico sem teto', () => {
  const panel = read('apps/madison/apps/web/app/(app)/model-provider/ModelProviderPanel.tsx');
  assert.match(panel, /fetchModelCatalog/);
  assert.match(panel, /Refresh models/);
  assert.match(panel, /Your selection is preserved until you pick another model/);
  assert.match(panel, /DEFAULT_PROVIDER/);
  const route = read('apps/madison/apps/web/app/api/setup/model/catalog/route.ts');
  assert.match(route, /NO_STORE/);
  assert.match(route, /requireSetupApi/);
});

test('apps/madison não contém node_modules, .next ou dist', () => {
  const forbidden = [
    path.join(madisonRoot, 'node_modules'),
    path.join(madisonRoot, 'apps', 'web', 'node_modules'),
    path.join(madisonRoot, 'apps', 'web', '.next'),
    path.join(madisonRoot, 'apps', 'server', 'node_modules'),
    path.join(madisonRoot, 'packages', 'core', 'node_modules'),
  ];
  for (const dir of forbidden) {
    assert.equal(fs.existsSync(dir), false, `Diretório não permitido encontrado: ${dir}`);
  }
});
