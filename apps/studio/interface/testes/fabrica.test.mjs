import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { criarFabrica } from '../fabrica.mjs';
import { extrairZipDocx, limparNomeCriativoDeArquivo } from '../fabrica-anexos.mjs';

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

function montarZipMinimo(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8');
    const comp = e.deflate ? zlib.deflateRawSync(raw) : raw;
    const method = e.deflate ? 8 : 0;
    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(lh, 30);
    locals.push(lh, comp);

    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);
    centrals.push(ch);
    offset += lh.length + comp.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

test('4. extrairZipDocx extrai texto e imagem embutida sem dependencias externas', () => {
  const xml = '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Residencial São Bernardo</w:t></w:r></w:p><w:p><w:r><w:t>3 suítes &amp; 128 m²</w:t></w:r></w:p></w:body></w:document>';
  const fakeImg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const zip = montarZipMinimo([
    { name: 'word/document.xml', data: xml, deflate: true },
    { name: 'word/media/fachada.jpg', data: fakeImg, deflate: false },
  ]);
  const out = extrairZipDocx(zip);
  assert.match(out.texto, /Residencial São Bernardo/);
  assert.match(out.texto, /3 suítes & 128 m²/);
  assert.equal(out.imagens.length, 1);
  assert.equal(out.imagens[0].nomeOriginal, 'fachada.jpg');
  assert.equal(limparNomeCriativoDeArquivo('Book_Empreendimento-Sao_Bernardo.pdf'), 'Book Empreendimento Sao Bernardo');
});

test('5. fabrica-anexos: upload TXT + JPG, pasta dedicada no Drive, remocao, prompt e copia para materiais/', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-anexos-test-'));
  const projDir = path.join(tmp, 'video-sb');
  fs.mkdirSync(projDir, { recursive: true });
  const driveCalls = [];
  const mockDrive = {
    estaConectado: async () => true,
    enviarMateriaisCriativo: async (args) => {
      driveCalls.push(args);
      return {
        ok: true,
        conectado: true,
        pastaNome: args.nomeCriativo,
        pastaDestino: `imobOS Studio / Criativos / ${args.nomeCriativo}`,
        driveFolderId: 'fld_sb_123',
        driveFolderUrl: 'https://drive.google.com/drive/folders/fld_sb_123',
        arquivosEnviados: args.arquivos.map((a) => a.nome),
      };
    },
  };

  try {
    const fab = criarFabrica({
      pastaAnexos: path.join(tmp, 'anexos'),
      obterGDrive: () => mockDrive,
    });
    const callUpload = async (urlStr, buf) => {
      const req = Readable.from([buf]);
      req.method = 'PUT';
      let st = 0; let data = null;
      const u = new URL(urlStr);
      await fab.rotas(req, {}, u.pathname, u, { json: (_r, s, d) => { st = s; data = d; }, lerCorpo: async () => '{}' });
      return { st, data };
    };

    const r1 = await callUpload(
      'http://localhost/api/fabrica/anexos/upload?nome=descritivo-sb.txt&criativo=Empreendimento%20S%C3%A3o%20Bernardo',
      Buffer.from('Apartamento 2 dormitórios, varanda gourmet, entrega 2027.'),
    );
    assert.equal(r1.st, 200);
    assert.equal(r1.data.drive.driveFolderId, 'fld_sb_123');
    const loteId = r1.data.loteId;

    const r2 = await callUpload(
      `http://localhost/api/fabrica/anexos/upload?loteId=${loteId}&nome=fachada.png`,
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    assert.equal(r2.st, 200);
    assert.equal(r2.data.imagens.length, 1);
    assert.equal(driveCalls.length, 2);
    assert.equal(driveCalls[1].driveFolderId, 'fld_sb_123');

    const prompt = fab.montarPromptFabrica({ briefing: { tema: '' }, anexosLoteId: loteId }, null);
    assert.match(prompt, /varanda gourmet/);
    assert.match(prompt, /materiais\//);

    const pedido = { titulo: 'Empreendimento São Bernardo', materiais: [] };
    const ap = await fab.aplicarAnexosAoProjeto(loteId, projDir, pedido, { tituloFinal: 'Empreendimento São Bernardo' });
    assert.equal(ap.imagensCopiadas.length, 1);
    assert.equal(ap.temTextoBook, true);
    assert.equal(ap.driveCriativo.driveFolderId, 'fld_sb_123');
    assert.equal(fs.existsSync(path.join(projDir, 'book-conteudo.txt')), true);
    assert.equal(fs.existsSync(path.join(projDir, 'materiais', ap.imagensCopiadas[0])), true);

    // Remocao de imagem individual
    const imgId = r2.data.imagens[0].id;
    let stDel = 0; let dataDel = null;
    const uDel = new URL(`http://localhost/api/fabrica/anexos/${loteId}/item/${imgId}`);
    await fab.rotas({ method: 'DELETE' }, {}, uDel.pathname, uDel, { json: (_r, s, d) => { stDel = s; dataDel = d; }, lerCorpo: async () => '{}' });
    assert.equal(stDel, 200);
    assert.equal(dataDel.imagens.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('6. ditado por voz universal (ditado.js/css) e upload de book estao plugados no index.html', () => {
  const html = fs.readFileSync(path.join(PUBLICO, 'index.html'), 'utf8');
  const ditJs = fs.readFileSync(path.join(PUBLICO, 'ditado.js'), 'utf8');
  const ditCss = fs.readFileSync(path.join(PUBLICO, 'ditado.css'), 'utf8');
  assert.match(html, /href="\/ditado\.css"/);
  assert.match(html, /src="\/ditado\.js"/);
  assert.match(html, /id="k-book-btn"/);
  assert.match(ditJs, /SpeechRecognition/);
  assert.match(ditJs, /pt-BR/);
  assert.match(ditJs, /MutationObserver/);
  assert.match(ditCss, /\.dt-mic\.ouvindo/);
});

test('7. gravador de narracao direto pelo microfone esta integrado em criarNarracao e ditado.css', () => {
  const html = fs.readFileSync(path.join(PUBLICO, 'index.html'), 'utf8');
  const ditCss = fs.readFileSync(path.join(PUBLICO, 'ditado.css'), 'utf8');
  assert.match(html, /narr-grav-btn/);
  assert.match(html, /MediaRecorder/);
  assert.match(html, /Gravar minha narração agora/);
  assert.match(html, /audio\/webm/);
  assert.match(html, /window\._NARR_GRAV_PARAR/);
  assert.match(html, /window\.DITADO\?\.parar\?\.\(\)/);
  assert.match(html, /Number\.isFinite\(a\.duration\)/);
  assert.match(html, /<audio controls preload="metadata"/);
  assert.match(ditCss, /\.narr-grav\b/);
  assert.match(ditCss, /\.narr-grav-btn\.gravando/);
  assert.match(ditCss, /\.arquivo\.audio audio/);
});
