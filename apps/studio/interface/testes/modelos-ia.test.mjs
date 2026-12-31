// =====================================================================================
// imobOS Studio — Testes offline do contrato MP-090 (preferência Gemini + ai-catalog-v1)
// Não altera projetos/, não chama APIs externas, não requer ffmpeg-static nem Docker.
// =====================================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import {
  MAX_PAGES_GUARD,
  classifyModelCategory,
  fetchDynamicModelCatalog,
  invalidateModelCatalogCache,
  mergeStudioCatalogModels,
  normalizeGeminiModelId,
} from '../modelos-ia.mjs';
import {
  DEFAULT_NEW_IA,
  IAS,
  ambienteParaTeste,
  atualizarCatalogoGemini,
  definirArquivoEscolha,
  escolha,
  infoIA,
  modelosDe,
  resetarEscolhaParaTeste,
  resolver,
  salvarEscolha,
  usarChaveGemini,
} from '../ias.mjs';
import { criarContasIA } from '../contas-ia.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(AQUI, '..', '..');

function makeTempChoiceFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imobos-studio-mp090-'));
  return { dir, file: path.join(dir, 'claude-escolha.json') };
}

function mockJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function mockReq({ method = 'POST', body = {}, headers = {} } = {}) {
  const stream = Readable.from([JSON.stringify(body)]);
  stream.method = method;
  stream.headers = headers;
  return stream;
}

function mockRes() {
  const headers = {};
  let statusCode = 0;
  let raw = '';
  return {
    setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
    getHeader: (k) => headers[k.toLowerCase()],
    writeHead: (code, h = {}) => {
      statusCode = code;
      for (const [k, v] of Object.entries(h)) headers[k.toLowerCase()] = v;
    },
    end: (chunk = '') => { raw += String(chunk); },
    get status() { return statusCode; },
    get headers() { return headers; },
    get json() { return JSON.parse(raw || '{}'); },
  };
}

const lerCorpo = async (req) => {
  let out = '';
  for await (const chunk of req) out += String(chunk);
  return out;
};

const jsonHelper = (res, status, obj, extraHeaders = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(obj));
};

test('1. Nova instalação assume Gemini como padrão e preserva escolha salva anterior', () => {
  const { dir, file } = makeTempChoiceFile();
  try {
    assert.equal(DEFAULT_NEW_IA, 'gemini');
    assert.equal(IAS[0], 'gemini');
    assert.deepEqual([...IAS].sort(), ['anthropic', 'antigravity', 'claude', 'codex', 'gemini', 'openai']);

    definirArquivoEscolha(file);
    resetarEscolhaParaTeste();
    assert.deepEqual(escolha(), { ia: 'gemini', modelo: '', esforco: '' });

    // Simula instalação existente com Claude/sonnet/high
    fs.writeFileSync(file, JSON.stringify({ ia: 'claude', modelo: 'sonnet', esforco: 'high' }));
    resetarEscolhaParaTeste();
    assert.deepEqual(escolha(), { ia: 'claude', modelo: 'sonnet', esforco: 'high' });
  } finally {
    resetarEscolhaParaTeste();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('2. Paginação completa (>5 modelos, sem teto nominal) e somente GET com header', async () => {
  invalidateModelCatalogCache();
  const seenCalls = [];

  // Gemini: 2 páginas, 7 modelos (inclui embeddings/imagem/áudio)
  const geminiFetch = async (url, init) => {
    seenCalls.push({ provider: 'gemini', url, init });
    assert.equal(init.method, 'GET');
    assert.equal(init.headers['x-goog-api-key'], 'AIza-secret-gemini-key');
    assert.ok(!url.includes('AIza-secret-gemini-key'));
    if (!url.includes('pageToken=')) {
      return mockJsonResponse({
        models: [
          { name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-2.5-flash-lite', displayName: 'Gemini 2.5 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/text-embedding-004', displayName: 'Text Embedding 004', supportedGenerationMethods: ['embedContent'] },
        ],
        nextPageToken: 'page-2',
      });
    }
    return mockJsonResponse({
      models: [
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.8-pro', displayName: 'Gemini 3.8 Pro', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/imagen-3.0', displayName: 'Imagen 3', supportedGenerationMethods: ['predict'] },
        { name: 'models/veo-2.0', displayName: 'Veo 2', supportedGenerationMethods: ['predictLongRunning'] },
      ],
    });
  };

  const gem = await fetchDynamicModelCatalog({ provider: 'gemini', apiKey: 'AIza-secret-gemini-key', fetchImpl: geminiFetch });
  assert.equal(gem.status, 'ok');
  assert.equal(gem.pagesFetched, 2);
  assert.equal(gem.totalDiscovered, 8);
  assert.equal(gem.modelCount, 5);
  assert.ok(gem.models.every((m) => m.cliCompatible === 'unknown' && m.costTier === 'unknown' && m.tools === 'unknown'));
  // Sem data explícita -> ordenação alfabética ascendente por id (sem inventar data pelo nome)
  assert.deepEqual(gem.models.map((m) => m.id), [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.5-pro',
    'gemini-3.8-flash',
    'gemini-3.8-pro',
    'imagen-3.0',
    'text-embedding-004',
    'veo-2.0',
  ]);

  // OpenAI: 2 páginas com has_more + after e created (timestamp)
  const openaiFetch = async (url, init) => {
    seenCalls.push({ provider: 'openai', url, init });
    assert.equal(init.method, 'GET');
    assert.equal(init.headers.Authorization, 'Bearer sk-openai-test-key');
    if (!url.includes('after=')) {
      return mockJsonResponse({
        data: [
          { id: 'gpt-4o-mini', created: 1700000100 },
          { id: 'whisper-1', created: 1700000050 },
        ],
        has_more: true,
        last_id: 'whisper-1',
      });
    }
    return mockJsonResponse({
      data: [{ id: 'gpt-5', created: 1750000000 }],
      has_more: false,
    });
  };

  const oai = await fetchDynamicModelCatalog({ provider: 'openai', apiKey: 'sk-openai-test-key', fetchImpl: openaiFetch });
  assert.equal(oai.status, 'ok');
  assert.equal(oai.pagesFetched, 2);
  assert.deepEqual(oai.models.map((m) => m.id), ['gpt-5', 'gpt-4o-mini', 'whisper-1']);
  assert.equal(oai.models[2].category, 'audio');

  // Anthropic: 2 páginas com limit + after_id e created_at ISO
  const anthropicFetch = async (url, init) => {
    seenCalls.push({ provider: 'anthropic', url, init });
    assert.equal(init.method, 'GET');
    assert.equal(init.headers['x-api-key'], 'sk-ant-test-key');
    assert.equal(init.headers['anthropic-version'], '2023-06-01');
    if (!url.includes('after_id=')) {
      return mockJsonResponse({
        data: [{ id: 'claude-3-5-haiku', display_name: 'Haiku', created_at: '2025-01-01T00:00:00Z' }],
        has_more: true,
        last_id: 'claude-3-5-haiku',
      });
    }
    return mockJsonResponse({
      data: [{ id: 'claude-sonnet-4', display_name: 'Sonnet 4', created_at: '2025-06-01T00:00:00Z' }],
      has_more: false,
    });
  };

  const ant = await fetchDynamicModelCatalog({ provider: 'anthropic', apiKey: 'sk-ant-test-key', fetchImpl: anthropicFetch });
  assert.equal(ant.status, 'ok');
  assert.equal(ant.pagesFetched, 2);
  assert.deepEqual(ant.models.map((m) => m.id), ['claude-sonnet-4', 'claude-3-5-haiku']);
  assert.equal(seenCalls.length, 6);
});

test('3. Classificação de modalidades e normalização de IDs Gemini', () => {
  assert.equal(normalizeGeminiModelId('models/gemini-3.8-flash'), 'gemini-3.8-flash');
  assert.equal(classifyModelCategory('gemini', { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }), 'llm');
  assert.equal(classifyModelCategory('gemini', { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }), 'embeddings');
  assert.equal(classifyModelCategory('gemini', { name: 'models/imagen-3.0' }), 'image');
  assert.equal(classifyModelCategory('gemini', { name: 'models/veo-2.0' }), 'video');
  assert.equal(classifyModelCategory('openai', { id: 'tts-1' }), 'audio');
  assert.equal(classifyModelCategory('openai', { id: 'custom-mystery-99' }), 'unknown');
});

test('4. Erros explícitos sem fallback pago (401/403, 429, loop e interrupção parcial)', async () => {
  invalidateModelCatalogCache();

  const auth401 = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-bad-key',
    fetchImpl: async () => mockJsonResponse({ error: 'bad' }, 401),
  });
  assert.equal(auth401.status, 'invalid_or_revoked_key');
  assert.equal(auth401.errorCode, 'invalid_or_revoked_key');

  const rate429 = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-rate-key',
    fetchImpl: async () => mockJsonResponse({ error: 'quota' }, 429),
  });
  assert.equal(rate429.status, 'rate_limited_or_quota_exceeded');
  assert.equal(rate429.errorCode, 'rate_limited_or_quota_exceeded');

  const loop = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-loop-key',
    fetchImpl: async () => mockJsonResponse({
      models: [{ name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] }],
      nextPageToken: 'same-token',
    }),
  });
  assert.equal(loop.status, 'pagination_loop_detected');
  assert.equal(loop.errorCode, 'pagination_loop_detected');

  let call = 0;
  const partial = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-partial-key',
    fetchImpl: async () => {
      call += 1;
      if (call === 1) {
        return mockJsonResponse({
          models: [{ name: 'models/gemini-page1', supportedGenerationMethods: ['generateContent'] }],
          nextPageToken: 'p2',
        });
      }
      throw new Error('network dropped');
    },
  });
  assert.equal(partial.status, 'pagination_interrupted_partial');
  assert.equal(partial.errorCode, 'pagination_interrupted_partial');
  assert.equal(partial.totalDiscovered, 1);

  const guardHit = await fetchDynamicModelCatalog({
    provider: 'gemini',
    apiKey: 'AIza-guard-key',
    maxPagesGuard: 2,
    fetchImpl: async (url) => {
      const idx = url.includes('tok-1') ? 2 : 1;
      return mockJsonResponse({
        models: [{ name: `models/gemini-p${idx}`, supportedGenerationMethods: ['generateContent'] }],
        nextPageToken: `tok-${idx}`,
      });
    },
  });
  assert.equal(guardHit.status, 'pagination_interrupted_partial');
  assert.equal(guardHit.pagesFetched, 2);
  assert.ok(MAX_PAGES_GUARD === 50);
});

test('5. Isolamento de cache por (scopeId, provider, sha256) e isolamento de credenciais entre IAs', async () => {
  const { dir, file } = makeTempChoiceFile();
  try {
    definirArquivoEscolha(file);
    resetarEscolhaParaTeste();

    let hits = 0;
    const mockFetch = async () => {
      hits += 1;
      return mockJsonResponse({
        models: [{ name: `models/gemini-v${hits}`, supportedGenerationMethods: ['generateContent'] }],
      });
    };

    const a1 = await fetchDynamicModelCatalog({ provider: 'gemini', apiKey: 'key-1', scopeId: 'proj-a', fetchImpl: mockFetch });
    const a1Cached = await fetchDynamicModelCatalog({ provider: 'gemini', apiKey: 'key-1', scopeId: 'proj-a', fetchImpl: mockFetch });
    const b1 = await fetchDynamicModelCatalog({ provider: 'gemini', apiKey: 'key-1', scopeId: 'proj-b', fetchImpl: mockFetch });
    const a2 = await fetchDynamicModelCatalog({ provider: 'gemini', apiKey: 'key-2', scopeId: 'proj-a', fetchImpl: mockFetch });
    assert.equal(a1.cached, false);
    assert.equal(a1Cached.cached, true);
    assert.equal(b1.cached, false);
    assert.equal(a2.cached, false);
    assert.equal(hits, 3);

    // Rotação via usarChaveGemini invalida cache e isola ambiente por IA
    const prevEnvGem = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      usarChaveGemini('AIza-vault-isolated-key');
      assert.equal(ambienteParaTeste('gemini', 'agente').GEMINI_API_KEY, 'AIza-vault-isolated-key');
      assert.equal(ambienteParaTeste('claude', 'agente').GEMINI_API_KEY, undefined);
      assert.equal(ambienteParaTeste('codex', 'agente').GEMINI_API_KEY, undefined);
      assert.equal(ambienteParaTeste('antigravity', 'agente').GEMINI_API_KEY, undefined);
      assert.equal(ambienteParaTeste('gemini', 'imagem').GEMINI_API_KEY, undefined);

      usarChaveGemini('');
      assert.equal(ambienteParaTeste('gemini', 'agente').GEMINI_API_KEY, undefined);
    } finally {
      if (prevEnvGem !== undefined) process.env.GEMINI_API_KEY = prevEnvGem;
    }
  } finally {
    resetarEscolhaParaTeste();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('6. IDs dinâmicos novos e modelo retirado preservado sem sobrescrever escolha', async () => {
  const { dir, file } = makeTempChoiceFile();
  try {
    definirArquivoEscolha(file);
    resetarEscolhaParaTeste();

    salvarEscolha({ ia: 'gemini', modelo: 'gemini-custom-preview-99' });
    assert.deepEqual(escolha(), { ia: 'gemini', modelo: 'gemini-custom-preview-99', esforco: '' });
    assert.deepEqual(resolver('', ''), { ia: 'gemini', modelo: 'gemini-custom-preview-99', esforco: '' });

    usarChaveGemini('AIza-catalog-test-key');
    await atualizarCatalogoGemini({
      forceRefresh: true,
      fetchImpl: async () => mockJsonResponse({
        models: [
          { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-pro', displayName: 'Gemini 3.8 Pro', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    });

    // Escolha salva NÃO foi substituída e é sinalizada como indisponível no catálogo atual
    assert.equal(escolha().modelo, 'gemini-custom-preview-99');
    const info = infoIA();
    assert.equal(info.catalogo.savedModelUnavailable, true);
    const merged = modelosDe('gemini');
    assert.ok(Object.hasOwn(merged, 'gemini-3.8-flash'));
    assert.ok(Object.hasOwn(merged, 'gemini-custom-preview-99'));
    assert.match(merged['gemini-custom-preview-99'], /verificar disponibilidade/i);

    const directMerge = mergeStudioCatalogModels({ '': 'Padrão' }, { models: [{ id: 'gemini-x', displayName: 'X', category: 'llm' }] }, 'gemini-old');
    assert.ok(Object.hasOwn(directMerge, 'gemini-x'));
    assert.ok(Object.hasOwn(directMerge, 'gemini-old'));
  } finally {
    usarChaveGemini('');
    resetarEscolhaParaTeste();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('7. Rota POST /api/ias/modelos exige sessão, envia no-store e nunca vaza chave', async () => {
  const { dir, file } = makeTempChoiceFile();
  try {
    definirArquivoEscolha(file);
    resetarEscolhaParaTeste();
    const secretKey = 'AIza-SUPER-SECRET-NEVER-LEAK-12345';
    usarChaveGemini(secretKey);

    const contas = criarContasIA({
      lerCorpo,
      json: jsonHelper,
      sessaoOk: (req) => req.headers['x-volktra-sessao'] === 'valid-session',
      trabalhoRodando: () => null,
      fetchImpl: async () => mockJsonResponse({
        models: [
          { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-pro', displayName: 'Gemini 3.8 Pro', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    });

    // Sem sessão -> 403
    const res403 = mockRes();
    const handled403 = await contas.tratar(
      mockReq({ method: 'POST', body: { ia: 'gemini' }, headers: {} }),
      res403,
      new URL('http://localhost:4600/api/ias/modelos')
    );
    assert.equal(handled403, true);
    assert.equal(res403.status, 403);
    assert.equal(res403.headers['cache-control'], 'no-store');

    // Com sessão -> 200, no-store, sem chave no payload
    const res200 = mockRes();
    await contas.tratar(
      mockReq({ method: 'POST', body: { ia: 'gemini', forcar: true }, headers: { 'x-volktra-sessao': 'valid-session' } }),
      res200,
      new URL('http://localhost:4600/api/ias/modelos')
    );
    assert.equal(res200.status, 200);
    assert.equal(res200.headers['cache-control'], 'no-store');
    assert.equal(res200.json.ok, true);
    assert.equal(res200.json.catalogo.modelCount, 2);
    assert.ok(!JSON.stringify(res200.json).includes(secretKey));
    assert.ok(Object.hasOwn(res200.json.modelos, 'gemini-3.8-flash'));

    // Erro 401 no provedor -> HTTP 502 (nunca 401 para não derrubar sessão local)
    const contas401 = criarContasIA({
      lerCorpo,
      json: jsonHelper,
      sessaoOk: () => true,
      trabalhoRodando: () => null,
      fetchImpl: async () => mockJsonResponse({ error: 'invalid' }, 401),
    });
    const res502 = mockRes();
    await contas401.tratar(
      mockReq({ method: 'POST', body: { ia: 'gemini', forcar: true } }),
      res502,
      new URL('http://localhost:4600/api/ias/modelos')
    );
    assert.equal(res502.status, 502);
    assert.equal(res502.json.ok, false);
    assert.equal(res502.json.catalogo.errorCode, 'invalid_or_revoked_key');
  } finally {
    usarChaveGemini('');
    resetarEscolhaParaTeste();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('8. Regressão: package.json e motores locais intocados (zero gerador pago externo)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(STUDIO_ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), [
    '@huggingface/transformers',
    'ffmpeg-static',
    'playwright',
    'three',
  ]);
  for (const rel of ['motor/animado.mjs', 'motor/transcrever.mjs', 'motor/gerar-voz.mjs']) {
    const src = fs.readFileSync(path.join(STUDIO_ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /api\.openai\.com\/v1\/images|veo-|sora-|runwayml|elevenlabs/i, `${rel} não deve introduzir gerador pago externo`);
  }
});
