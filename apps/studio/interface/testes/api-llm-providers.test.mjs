import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import {
  classifyModelCategory,
  fetchDynamicModelCatalog,
  invalidateModelCatalogCache,
  mergeStudioCatalogModels,
} from '../modelos-ia.mjs';
import { rodarApiLlm } from '../api-llm.mjs';
import {
  traduzirErroIA,
  usarChaveProvedor,
  definirArquivoEscolha,
  resetarEscolhaParaTeste,
  escolha,
} from '../ias.mjs';
import { criarAtualizacoes } from '../atualizacoes.mjs';

function mockJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeTempDir(prefix = 'studio-llm-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('1. apiMode exibe todos os modelos LLM (>10, sem teto e sem sufixo CLI) com mais novos primeiro', async () => {
  invalidateModelCatalogCache();

  // Gemini: 12 modelos LLM + 2 de imagem que devem ir para "image"
  const gemModels = [
    { name: 'models/gemini-2.0-flash', displayName: 'Gemini 2.0 Flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-flash-lite', displayName: 'Gemini 2.5 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-flash-image', displayName: 'Gemini 2.5 Flash Image', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3-flash-preview', displayName: 'Gemini 3 Flash Preview', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.1-pro-preview', displayName: 'Gemini 3.1 Pro Preview', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.1-flash-lite', displayName: 'Gemini 3.1 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3-pro-image', displayName: 'Gemini 3 Pro Image', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-carbon', displayName: 'Gemini 4 Carbon', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-helium', displayName: 'Gemini 4 Helium', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-neon', displayName: 'Gemini 4 Neon', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/deep-research-preview-04-2026', displayName: 'Deep Research Preview', supportedGenerationMethods: ['generateContent'] },
  ];

  assert.equal(classifyModelCategory('gemini', { id: 'gemini-2.5-flash-image', supportedGenerationMethods: ['generateContent'] }), 'image');
  assert.equal(classifyModelCategory('gemini', { id: 'gemini-3-pro-image', supportedGenerationMethods: ['generateContent'] }), 'image');

  const gemCat = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-test-key-00000000',
    fetchImpl: async () => mockJsonResponse({ models: gemModels }),
  });
  const gemMerged = mergeStudioCatalogModels(
    { '': 'Automático (padrão)', pro: 'Pro' },
    gemCat,
    '',
    { apiMode: true }
  );
  const gemKeys = Object.keys(gemMerged);
  assert.equal(gemKeys.length, 12);
  assert.ok(!gemKeys.includes(''));
  assert.ok(!gemKeys.includes('pro'));
  assert.ok(!gemKeys.includes('gemini-2.5-flash-image'));
  assert.ok(!gemKeys.includes('gemini-3-pro-image'));
  assert.ok(gemKeys.slice(0, 4).every((id) => id.startsWith('gemini-4-')));
  assert.equal(gemKeys.at(-1), 'deep-research-preview-04-2026');
  assert.ok(Object.values(gemMerged).every((lbl) => !lbl.includes('CLI não confirmada')));

  // OpenAI: ordenado por created decrescente
  const openaiCat = await fetchDynamicModelCatalog({
    provider: 'openai',
    apiKey: 'sk-openai-test-00000000',
    fetchImpl: async () => mockJsonResponse({
      data: [
        { id: 'gpt-4o-mini', created: 1700000100 },
        { id: 'gpt-5-turbo', created: 1750000500 },
        { id: 'o4-mini', created: 1740000300 },
      ],
    }),
  });
  const openaiMerged = mergeStudioCatalogModels({}, openaiCat, '', { apiMode: true });
  assert.deepEqual(Object.keys(openaiMerged), ['gpt-5-turbo', 'o4-mini', 'gpt-4o-mini']);

  // Anthropic: ordenado por created_at decrescente
  const anthCat = await fetchDynamicModelCatalog({
    provider: 'anthropic',
    apiKey: 'sk-ant-test-00000000',
    fetchImpl: async () => mockJsonResponse({
      data: [
        { id: 'claude-sonnet-4-20250514', display_name: 'Claude Sonnet 4', created_at: '2025-05-14T00:00:00Z' },
        { id: 'claude-opus-4-6-20260201', display_name: 'Claude Opus 4.6', created_at: '2026-02-01T00:00:00Z' },
      ],
    }),
  });
  const anthMerged = mergeStudioCatalogModels({}, anthCat, '', { apiMode: true });
  assert.deepEqual(Object.keys(anthMerged), ['claude-opus-4-6-20260201', 'claude-sonnet-4-20250514']);
});

test('2. rodarApiLlm pergunta direta para Gemini, OpenAI e Anthropic (headers seguros, sem chave na URL)', async () => {
  const seen = [];

  // Gemini
  const gem = await rodarApiLlm({
    provider: 'gemini',
    apiKey: 'AIza-secret-gem-123456',
    model: 'gemini-4-helium',
    modo: 'pergunta',
    prompt: 'Diga pronto',
    fetchImpl: async (url, init) => {
      seen.push({ p: 'gemini', url, init });
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-helium:generateContent');
      assert.ok(!url.includes('AIza-secret-gem-123456'));
      assert.equal(init.headers['x-goog-api-key'], 'AIza-secret-gem-123456');
      return mockJsonResponse({
        candidates: [{ content: { parts: [{ text: 'pronto' }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 },
      });
    },
  }).fim;
  assert.equal(gem.ok, true);
  assert.equal(gem.texto, 'pronto');
  assert.equal(gem.tokens?.total, 12);

  // OpenAI
  const oai = await rodarApiLlm({
    provider: 'openai',
    apiKey: 'sk-secret-oai-123456',
    model: 'gpt-5-turbo',
    modo: 'pergunta',
    prompt: 'Diga pronto',
    fetchImpl: async (url, init) => {
      seen.push({ p: 'openai', url, init });
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      assert.ok(!url.includes('sk-secret-oai-123456'));
      assert.equal(init.headers.Authorization, 'Bearer sk-secret-oai-123456');
      return mockJsonResponse({
        choices: [{ message: { content: 'pronto' } }],
        usage: { prompt_tokens: 11, completion_tokens: 3 },
      });
    },
  }).fim;
  assert.equal(oai.ok, true);
  assert.equal(oai.texto, 'pronto');
  assert.equal(oai.tokens?.total, 14);

  // Anthropic
  const ant = await rodarApiLlm({
    provider: 'anthropic',
    apiKey: 'sk-ant-secret-123456',
    model: 'claude-sonnet-4-20250514',
    modo: 'pergunta',
    prompt: 'Diga pronto',
    fetchImpl: async (url, init) => {
      seen.push({ p: 'anthropic', url, init });
      assert.equal(url, 'https://api.anthropic.com/v1/messages');
      assert.ok(!url.includes('sk-ant-secret-123456'));
      assert.equal(init.headers['x-api-key'], 'sk-ant-secret-123456');
      assert.equal(init.headers['anthropic-version'], '2023-06-01');
      return mockJsonResponse({
        content: [{ type: 'text', text: 'pronto' }],
        usage: { input_tokens: 9, output_tokens: 4 },
      });
    },
  }).fim;
  assert.equal(ant.ok, true);
  assert.equal(ant.texto, 'pronto');
  assert.equal(ant.tokens?.total, 13);
  assert.equal(seen.length, 3);
});

test('3. rodarApiLlm agente executa write_file/read_file em sandbox e bloqueia traversal ../', async () => {
  const dir = makeTempDir('studio-agent-');
  const outside = path.join(path.dirname(dir), `escape-${Date.now()}.txt`);
  try {
    let step = 0;
    let toolResults = null;
    const res = await rodarApiLlm({
      provider: 'openai',
      apiKey: 'sk-agent-test-123456',
      model: 'gpt-5-turbo',
      modo: 'agente',
      prompt: 'Crie nota.txt e tente escapar',
      cwd: dir,
      fetchImpl: async (_url, init) => {
        step += 1;
        const body = JSON.parse(init.body);
        if (step === 1) {
          return mockJsonResponse({
            choices: [{
              message: {
                role: 'assistant',
                content: 'Vou gravar e ler o arquivo.',
                tool_calls: [
                  { id: 'c1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'nota.txt', content: 'ok-sandbox' }) } },
                  { id: 'c2', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: 'nota.txt' }) } },
                  { id: 'c3', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: `../${path.basename(outside)}`, content: 'nao-pode' }) } },
                ],
              },
            }],
          });
        }
        toolResults = body.messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content));
        return mockJsonResponse({
          choices: [{ message: { role: 'assistant', content: 'Concluído com segurança.' } }],
        });
      },
    }).fim;

    assert.equal(res.ok, true);
    assert.equal(res.turnos, 2);
    assert.equal(fs.readFileSync(path.join(dir, 'nota.txt'), 'utf8'), 'ok-sandbox');
    assert.equal(fs.existsSync(outside), false);
    assert.equal(toolResults[0].ok, true);
    assert.equal(toolResults[1].ok, true);
    assert.equal(toolResults[1].content, 'ok-sandbox');
    assert.equal(toolResults[2].ok, false);
    assert.match(toolResults[2].error, /Acesso negado/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    if (fs.existsSync(outside)) fs.rmSync(outside, { force: true });
  }
});

test('4. traduzirErroIA distingue 401/403 (chave), 404 (modelo) e 400 genérico', () => {
  const err401 = traduzirErroIA('openai', 'HTTP 401: Incorrect API key provided');
  assert.match(err401, /OpenAI/);
  assert.match(err401, /chave da API/i);
  assert.ok(!err401.includes('no Google'));

  const err404 = traduzirErroIA('gemini', 'HTTP 404: This model models/gemini-2.5-flash is no longer available');
  assert.match(err404, /modelo selecionado não está disponível/i);
  assert.ok(!/apagada|revogada/i.test(err404));

  const err400 = traduzirErroIA('gemini', 'HTTP 400: INVALID_ARGUMENT response modalities TEXT not supported');
  assert.match(err400, /HTTP 400/);
  assert.ok(!/apagada|revogada/i.test(err400));
});

test('5. criarContasIA salva chaves AES-256-GCM (Gemini/OpenAI/Anthropic), carrega catálogo e testa via HTTP', async () => {
  const dir = makeTempDir('studio-contas-');
  const keyFile = path.join(dir, 'vault.key');
  const choiceFile = path.join(dir, 'escolha.json');
  fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('base64'));

  const childScript = `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import path from 'node:path';
    import { criarContasIA } from './interface/contas-ia.mjs';
    import { escolha } from './interface/ias.mjs';

    const mockJson = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const mockFetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('generativelanguage.googleapis.com') && init.method === 'GET') {
        return mockJson({ models: [{ name: 'models/gemini-4-helium', displayName: 'Gemini 4 Helium', supportedGenerationMethods: ['generateContent'] }] });
      }
      if (u.includes('generativelanguage.googleapis.com') && init.method === 'POST') {
        return mockJson({ candidates: [{ content: { parts: [{ text: 'pronto' }] } }] });
      }
      if (u.includes('api.openai.com/v1/models')) {
        return mockJson({ data: [{ id: 'gpt-5-turbo', created: 1750000000 }] });
      }
      if (u.includes('api.openai.com/v1/chat/completions')) {
        return mockJson({ choices: [{ message: { content: 'pronto' } }] });
      }
      if (u.includes('api.anthropic.com/v1/models')) {
        return mockJson({ data: [{ id: 'claude-sonnet-4-20250514', display_name: 'Claude Sonnet 4', created_at: '2025-05-14T00:00:00Z' }] });
      }
      if (u.includes('api.anthropic.com/v1/messages')) {
        return mockJson({ content: [{ type: 'text', text: 'pronto' }] });
      }
      throw new Error('Unexpected fetch: ' + u);
    };
    globalThis.fetch = mockFetch;

    const contas = criarContasIA({
      lerCorpo: async (req) => req._body || '{}',
      json: (res, status, data) => { res._status = status; res._data = data; },
      sessaoOk: () => true,
      trabalhoRodando: () => null,
      fetchImpl: mockFetch,
    });

    for (const [ia, chave] of [
      ['gemini', 'AIzaSyFakeKeyForTesting12345'],
      ['openai', 'sk-proj-FakeOpenAIKeyForTesting12345'],
      ['anthropic', 'sk-ant-FakeAnthropicKeyForTesting12345'],
    ]) {
      const resSave = {};
      await contas.tratar({ method: 'POST', _body: JSON.stringify({ ia, chave }) }, resSave, new URL('http://localhost/api/ias/chave'));
      assert.equal(resSave._status, 200);
      assert.equal(resSave._data.catalogo.status, 'ok');
      assert.ok(Object.keys(resSave._data.modelos).length >= 1);

      const resTest = {};
      await contas.tratar({ method: 'POST', _body: JSON.stringify({ ia }) }, resTest, new URL('http://localhost/api/ias/testar'));
      assert.equal(resTest._status, 200);

      let ok = false;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 40));
        const resGet = {};
        await contas.tratar({ method: 'GET' }, resGet, new URL('http://localhost/api/ias'));
        const item = resGet._data.ias.find((x) => x.id === ia);
        if (item?.tarefa?.estado === 'ok') { ok = true; break; }
        if (item?.tarefa?.estado === 'erro') throw new Error('Teste ' + ia + ' falhou: ' + item.tarefa.texto);
      }
      assert.equal(ok, true, 'Teste HTTP direto para ' + ia + ' deve concluir com ok');
    }

    assert.equal(escolha().ia, 'gemini');
    assert.ok(fs.existsSync(path.join(process.env.VOLKTRA_APP_DATA, 'ias', 'cofre.dat')));
    console.log('CONTAS_ISOLATED_OK');
  `;

  try {
    const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', childScript], {
      cwd: studioRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        STUDIO_SERVER_MODE: '1',
        STUDIO_VAULT_KEY_FILE: keyFile,
        VOLKTRA_APP_DATA: dir,
        STUDIO_ESCOLHA_ARQ: choiceFile,
      },
    });
    assert.equal(r.status, 0, `Subprocesso falhou:\nSTDOUT:${r.stdout}\nSTDERR:${r.stderr}`);
    assert.match(r.stdout, /CONTAS_ISOLATED_OK/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('6. criarAtualizacoes em modoServidor retorna online: null sem checar 3.1.4 externo', async () => {
  const dir = makeTempDir('studio-upd-');
  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => { fetchCalled = true; throw new Error('não deve chamar internet'); };
  try {
    const upd = criarAtualizacoes({
      RAIZ: dir,
      lerCorpo: async () => '{}',
      json: (res, status, data) => { res._status = status; res._data = data; },
      sessaoOk: () => true,
      trabalhoRodando: () => null,
      modoServidor: true,
    });
    const res = {};
    await upd.tratar({ method: 'GET' }, res, new URL('http://localhost/api/atualizacao'));
    assert.equal(res._status, 200);
    assert.equal(res._data.modoServidor, true);
    assert.equal(res._data.online, null);
    assert.equal(res._data.voltar, false);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = origFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
