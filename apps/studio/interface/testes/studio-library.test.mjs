import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerPacote, listarPacotes, cenaDePacote } from '../../motor/estilos.mjs';
import { buscar, baixar } from '../../motor/midia.mjs';
import { criarMidia } from '../midia.mjs';

const STUDIO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXPECTED_STYLES = [
  ['painel-metricas', 'painel-kpi'],
  ['antes-depois', 'duelo-split'],
  ['cartela-impacto', 'cartela-eva'],
  ['comparacao-barras', 'barras-vencedor'],
  ['ficha-imovel', 'card-imovel'],
];

test('1. Todos os 5 pacotes de estilo nativos passam em lerPacote(), listarPacotes() e cenaDePacote()', () => {
  const pacotes = listarPacotes();
  const ids = pacotes.map((p) => p.id);
  for (const [styleId, sceneType] of EXPECTED_STYLES) {
    const dir = path.join(STUDIO_ROOT, 'estilos', styleId);
    const parsed = lerPacote(dir);
    assert.deepEqual(parsed.erros, [], `Erros em ${styleId}: ${parsed.erros.join('; ')}`);
    assert.equal(parsed.id, styleId);
    assert.ok(ids.includes(styleId), `${styleId} ausente em listarPacotes()`);
    const resolved = cenaDePacote(sceneType);
    assert.ok(resolved && resolved.pacote === styleId, `${sceneType} não resolveu para ${styleId}`);
    const js = fs.readFileSync(path.join(resolved.dir, 'cena.js'), 'utf8');
    assert.doesNotMatch(js, /Math\.random\(|Date\.now\(/, `${styleId} deve ser determinístico`);
  }
});

test('2. Banco de mídia "acervo" busca B-rolls locais, copia com créditos e bloqueia traversal', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-broll-'));
  const projDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-proj-'));
  const prev = process.env.STUDIO_ACERVO_BROLL_DIR;
  try {
    const catDir = path.join(dir, 'imoveis');
    const thumbDir = path.join(dir, '.thumbs', 'imoveis');
    fs.mkdirSync(catDir, { recursive: true });
    fs.mkdirSync(thumbDir, { recursive: true });
    fs.writeFileSync(path.join(catDir, 'apartamento-luxo-12345.mp4'), Buffer.from('fake-mp4-data'));
    fs.writeFileSync(path.join(thumbDir, 'apartamento-luxo-12345.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    fs.writeFileSync(
      path.join(dir, 'CREDITOS.csv'),
      'arquivo,autor,link\napartamento-luxo-12345.mp4,Maria Silva,https://pexels.com/video/12345\n',
      'utf8'
    );
    process.env.STUDIO_ACERVO_BROLL_DIR = dir;

    const r = await buscar({ texto: 'imoveis apartamento', tipo: 'video', bancos: ['acervo'] });
    assert.equal(r.itens.length, 1);
    assert.equal(r.itens[0].banco, 'acervo');
    assert.equal(r.itens[0].autor, 'Maria Silva');
    assert.match(r.itens[0].previa, /^\/api\/midia\/acervo-thumb\/imoveis\//);

    // Copia para materiais/ e anota creditos.txt
    const copied = await baixar(r.itens[0], projDir);
    assert.match(copied.arquivo, /^materiais\/acervo-.*\.mp4$/);
    assert.ok(fs.existsSync(path.join(projDir, copied.arquivo)));
    const credsTxt = fs.readFileSync(path.join(projDir, 'materiais', 'creditos.txt'), 'utf8');
    assert.match(credsTxt, /Maria Silva/);

    // Traversal deve ser rejeitado
    await assert.rejects(
      () => baixar({ ...r.itens[0], caminhoLocal: path.join(dir, '..', 'fora.mp4') }, projDir),
      /inválido|indisponível/i
    );

    // API interface/midia.mjs não vaza caminhoLocal e serve thumbnail
    const midiaApi = criarMidia({ pastaDoProjeto: () => projDir });
    const json = (res, status, data) => { res._status = status; res._data = data; };

    const resBancos = {};
    await midiaApi.rotas({ method: 'GET' }, resBancos, '/api/midia/bancos', { json, lerCorpo: async () => '{}' });
    const acervoBanco = resBancos._data.find((b) => b.id === 'acervo');
    assert.equal(acervoBanco.ligado, true);

    const resBusca = {};
    await midiaApi.rotas(
      { method: 'POST' },
      resBusca,
      '/api/midia/buscar',
      { json, lerCorpo: async () => JSON.stringify({ texto: 'imoveis', tipo: 'video', bancos: ['acervo'] }) }
    );
    assert.equal(resBusca._status, 200);
    assert.equal(resBusca._data.itens[0].caminhoLocal, undefined);
    assert.equal(resBusca._data.itens[0].url, undefined);

    let thumbStatus = 0;
    let thumbBuf = null;
    await midiaApi.rotas(
      { method: 'GET' },
      {
        writeHead: (s) => { thumbStatus = s; },
        end: (b) => { thumbBuf = b; },
      },
      '/api/midia/acervo-thumb/imoveis/apartamento-luxo-12345.jpg',
      { json, lerCorpo: async () => '{}' }
    );
    assert.equal(thumbStatus, 200);
    assert.ok(thumbBuf && thumbBuf.length === 4);
  } finally {
    if (prev === undefined) delete process.env.STUDIO_ACERVO_BROLL_DIR;
    else process.env.STUDIO_ACERVO_BROLL_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});
