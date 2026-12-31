import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarFabrica } from '../fabrica.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLICO = path.join(HERE, '..', 'publico');

test('1. fabrica.js renderiza overlays via portal no document.body e trata Escape', () => {
  const js = fs.readFileSync(path.join(PUBLICO, 'fabrica.js'), 'utf8');
  assert.match(js, /id\s*=\s*['"]fc-overlays['"]/);
  assert.match(js, /document\.body\.appendChild\(portal\)/);
  assert.match(js, /e\.key\s*!==\s*['"]Escape['"]/);
  assert.match(js, /#tela-fabrica'\)\?\.classList\.contains\('ativa'\)/);
  assert.doesNotMatch(js, /onclick="irPara\('lista'\)"/);

  const mShell = js.match(/function htmlShell\(\)\s*\{[\s\S]*?\n\s{2}\}/);
  assert.ok(mShell, 'htmlShell deve existir');
  assert.equal(mShell[0].includes('htmlModal()'), false, 'htmlShell nao deve conter htmlModal()');
  assert.equal(mShell[0].includes('htmlDock()'), false, 'htmlShell nao deve conter htmlDock()');
  assert.equal(mShell[0].includes('htmlLightbox()'), false, 'htmlShell nao deve conter htmlLightbox()');
});

test('2. fabrica.css evita containing block de animacao e eleva z-index de modal/lightbox', () => {
  const css = fs.readFileSync(path.join(PUBLICO, 'fabrica.css'), 'utf8');
  assert.match(css, /#tela-fabrica\s*>\s*#fc-raiz\s*\{[^}]*animation:\s*none\s*!important/);
  assert.match(css, /\.fc-modal-bg\s*\{[^}]*z-index:\s*2000;/);
  assert.match(css, /\.fc-lightbox\s*\{[^}]*z-index:\s*2100;/);
});

test('3. criarFabrica resolve imagens relativas de meus-estilos (#113) e expoe /api/fabrica/catalogo', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fabrica-test-'));
  const prevDir = process.env.STUDIO_FABRICA_DIR;
  try {
    const dir113 = path.join(tmp, 'efeitos-e-estilos', 'meus-estilos', '113-simbolo-na-vida-real');
    fs.mkdirSync(path.join(dir113, 'imagens'), { recursive: true });
    fs.writeFileSync(path.join(dir113, 'imagens', 'quadro-1.jpg'), Buffer.from('jpg'));
    fs.writeFileSync(path.join(dir113, 'FICHA.json'), JSON.stringify({
      numero: 113,
      nome: 'Símbolo na vida real',
      imagens: ['quadro-1.jpg'],
    }));
    fs.writeFileSync(path.join(tmp, 'efeitos-e-estilos', 'CATALOGO-ESTILOS-v2.json'), JSON.stringify([
      { id: 'painel-do-comprador', numero: 1, nome: 'Painel do comprador', imagens: [] },
    ]));
    fs.mkdirSync(path.join(tmp, 'skills', 'regras-da-fabrica'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'skills', 'regras-da-fabrica', 'SKILL.md'), '---\nname: Regras\ndescription: Casa\n---\n');

    process.env.STUDIO_FABRICA_DIR = tmp;
    const fab = criarFabrica({});
    const dados = fab.carregar();
    assert.equal(dados.meusEstilos.length, 1);
    assert.equal(
      dados.meusEstilos[0].imagensUrls[0],
      '/api/fabrica/img/meus-estilos/113-simbolo-na-vida-real/imagens/quadro-1.jpg',
    );
    assert.equal(
      dados.meusEstilos[0].capaUrl,
      '/api/fabrica/img/meus-estilos/113-simbolo-na-vida-real/imagens/quadro-1.jpg',
    );

    let st = 0;
    let body = null;
    await fab.rotas({ method: 'GET' }, {}, '/api/fabrica/catalogo', new URL('http://localhost/api/fabrica/catalogo'), {
      json: (_r, s, d) => { st = s; body = d; },
      lerCorpo: async () => '{}',
    });
    assert.equal(st, 200);
    assert.equal(body.meusEstilos.length, 1);
    assert.equal(body.formatos.length, 1);
    assert.equal(body.skills.length, 1);
    assert.equal(body.meusEstilos[0].id, '113-simbolo-na-vida-real');
  } finally {
    if (prevDir === undefined) delete process.env.STUDIO_FABRICA_DIR;
    else process.env.STUDIO_FABRICA_DIR = prevDir;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
