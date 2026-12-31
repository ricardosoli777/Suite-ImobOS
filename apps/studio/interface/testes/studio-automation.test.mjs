import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pararIA } from '../ias.mjs';
import { resolverCaminhoSeguro, rodarApiLlm } from '../api-llm.mjs';
import { crc32, criarZipBuffer } from '../zip-simples.mjs';
import { criarEditor } from '../edicao-claude.mjs';

function makeTempDir(prefix = 'studio-auto-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function mockJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('1. pararIA cancela chamada HTTP direta (pid: null) via kill()', async () => {
  const { proc, fim } = rodarApiLlm({
    provider: 'gemini',
    apiKey: 'AIza-cancel-test-000000',
    model: 'gemini-4-helium',
    modo: 'pergunta',
    prompt: 'Teste cancelamento',
    fetchImpl: (_url, init) =>
      new Promise((_, reject) => {
        if (init.signal?.aborted) return reject(new Error('Cancelado.'));
        init.signal?.addEventListener('abort', () => reject(new Error('Cancelado.')), { once: true });
      }),
  });

  assert.equal(proc.pid, null);
  setTimeout(() => pararIA(proc), 30);
  const res = await fim;
  assert.equal(res.ok, false);
  assert.match(res.erros.join(' '), /Cancelado/i);
});

test('2. modo imagem permite write_file(imagem.html) + run_node(desenhar.mjs) e bloqueia outros scripts', async () => {
  const dir = makeTempDir('studio-img-mode-');
  try {
    let step = 0;
    let toolResults = [];
    const res = await rodarApiLlm({
      provider: 'openai',
      apiKey: 'sk-img-test-000000',
      model: 'gpt-5-turbo',
      modo: 'imagem',
      prompt: 'Desenhe um card minimalista',
      cwd: dir,
      fetchImpl: async (_url, init) => {
        step += 1;
        const body = JSON.parse(init.body);
        if (step === 1) {
          return mockJson({
            choices: [{
              message: {
                role: 'assistant',
                content: 'Escrevendo cena e testando bloqueio.',
                tool_calls: [
                  { id: 't1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'imagem.html', content: '<h1>ok</h1>' }) } },
                  { id: 't2', type: 'function', function: { name: 'run_node', arguments: JSON.stringify({ args: ['outro.mjs'] }) } },
                ],
              },
            }],
          });
        }
        toolResults = body.messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content));
        return mockJson({
          choices: [{ message: { role: 'assistant', content: 'PRONTO' } }],
        });
      },
    }).fim;

    assert.equal(res.ok, true);
    assert.equal(res.texto, 'PRONTO');
    assert.equal(fs.readFileSync(path.join(dir, 'imagem.html'), 'utf8'), '<h1>ok</h1>');
    assert.equal(toolResults[0].ok, true);
    assert.equal(toolResults[1].ok, false);
    assert.match(toolResults[1].error, /desenhar\.mjs/i);

    // Traversal continua bloqueado mesmo com barras invertidas
    assert.throws(() => resolverCaminhoSeguro(dir, '..\\fora.txt'), /Acesso negado/i);
    assert.throws(() => resolverCaminhoSeguro(dir, '../fora.txt'), /Acesso negado/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('3. criarZipBuffer gera arquivo PKZIP STORE válido com CRC32 e EOCD', () => {
  const payloadA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const payloadB = Buffer.from('Legenda teste #imobOS', 'utf8');
  const zip = criarZipBuffer([
    { nome: '01.png', dados: payloadA },
    { nome: 'legenda-post.txt', dados: payloadB },
  ]);

  // Local file header signature
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // Compression method STORE (0)
  assert.equal(zip.readUInt16LE(8), 0);
  // CRC32 do primeiro arquivo
  assert.equal(zip.readUInt32LE(14), crc32(payloadA));
  // Filename bytes
  assert.equal(zip.subarray(30, 36).toString('utf8'), '01.png');
  // End of Central Directory no final (22 bytes)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
});

test('4. criarEditor().resumoFila() reporta fila vazia corretamente e projeto aguardando', () => {
  const dir = makeTempDir('studio-fila-');
  try {
    const projetos = path.join(dir, 'projetos');
    fs.mkdirSync(projetos, { recursive: true });
    const ed = criarEditor(dir, projetos);
    assert.deepEqual(ed.resumoFila(), { rodando: null, fila: [], totalNaFila: 0 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('5. criarImagemIA em modoServidor lista gemini, openai e anthropic', () => {
  const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const script = `
    import assert from 'node:assert/strict';
    import { criarImagemIA } from './interface/imagem-ia.mjs';
    import { usarChaveProvedor } from './interface/ias.mjs';
    usarChaveProvedor('gemini', 'AIzaFakeKey1234567890');
    const img = criarImagemIA({
      PROJETOS: '/tmp',
      slug: (s) => s.toLowerCase(),
      enviarArquivo: () => {},
      paraLixeira: async () => {},
    });
    const res = {};
    const json = (r, status, data) => { r._status = status; r._data = data; };
    await img.rotas({ method: 'GET' }, res, '/api/imagem-ia/ias', { json, lerCorpo: async () => '{}' });
    assert.equal(res._status, 200);
    assert.deepEqual(res._data.ias.map((x) => x.id), ['gemini', 'openai', 'anthropic']);
    assert.equal(res._data.ias[0].instalado, true);
    assert.equal(res._data.ias[0].conectado, true);
    console.log('IMAGEM_SERVER_OK');
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: studioRoot,
    encoding: 'utf8',
    env: { ...process.env, STUDIO_SERVER_MODE: '1' },
  });
  assert.equal(r.status, 0, `Subprocesso falhou:\n${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /IMAGEM_SERVER_OK/);
});

test('6. roteiro-claude suporta tipo carrossel no prompt (mocked HTTP)', async () => {
  const origFetch = globalThis.fetch;
  let capturedPrompt = '';
  const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const script = `
    import assert from 'node:assert/strict';
    import { usarChaveProvedor, definirArquivoEscolha, resetarEscolhaParaTeste } from './interface/ias.mjs';
    import { gerarRoteiro } from './interface/roteiro-claude.mjs';
    import fs from 'node:fs';
    import os from 'node:os';
    import path from 'node:path';
    const tmp = path.join(os.tmpdir(), 'rot-carrossel-' + Date.now() + '.json');
    definirArquivoEscolha(tmp);
    resetarEscolhaParaTeste();
    usarChaveProvedor('gemini', 'AIzaFakeRotKey12345678');
    let promptVisto = '';
    globalThis.fetch = async (_url, init) => {
      const b = JSON.parse(init.body);
      promptVisto = b.contents[0].parts[0].text;
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'TÍTULO: 5 dicas\\n\\nSLIDE 1 (CAPA): Teste' }] } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const out = await gerarRoteiro({ ideia: 'Financiamento imobiliário', tipo: 'carrossel', tom: 'informativo', modelo: 'gemini-3.1-flash-lite' });
    assert.match(promptVisto, /SLIDE 1 \\(CAPA\\)/);
    assert.match(promptVisto, /carrossel/i);
    assert.match(out, /TÍTULO: 5 dicas/);
    try { fs.unlinkSync(tmp); } catch {}
    console.log('ROTEIRO_CARROSSEL_OK');
  `;
  try {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: studioRoot,
      encoding: 'utf8',
      env: { ...process.env, STUDIO_SERVER_MODE: '1' },
    });
    assert.equal(r.status, 0, `Subprocesso falhou:\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /ROTEIRO_CARROSSEL_OK/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
