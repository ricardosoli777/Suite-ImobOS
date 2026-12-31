import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Writable } from 'node:stream';
import { listarPacotes } from '../../motor/estilos.mjs';
import { buscar, baixar, resumoAcervoBroll } from '../../motor/midia.mjs';
import { criarMidia } from '../midia.mjs';
import { criarFabrica, extrairSecoes, extrairGanchos } from '../fabrica.mjs';

const REMOVED_STYLES = [
  'painel-metricas',
  'antes-depois',
  'cartela-impacto',
  'comparacao-barras',
  'ficha-imovel',
];

test('1. Os 5 estilos extras antigos foram removidos de listarPacotes()', () => {
  const ids = listarPacotes().map((p) => p.id);
  for (const styleId of REMOVED_STYLES) {
    assert.ok(!ids.includes(styleId), `${styleId} ainda está presente em listarPacotes()`);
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
    assert.match(r.itens[0].previaVideo, /^\/api\/midia\/acervo-video\/imoveis\//);

    // Resumo do acervo com nomes amigáveis em pt-BR
    const resumo = resumoAcervoBroll();
    assert.equal(resumo.ativo, true);
    assert.equal(resumo.total, 1);
    assert.deepEqual(resumo.categorias, [{ id: 'imoveis', nome: 'Imóveis', qtd: 1 }]);

    // Busca vazia com categoria no acervo local
    const rVazio = await buscar({ texto: '', tipo: 'video', bancos: ['acervo'], categoria: 'imoveis' });
    assert.equal(rVazio.itens.length, 1);
    assert.equal(rVazio.itens[0].id, r.itens[0].id);

    // Categoria inexistente não retorna itens de outra categoria
    const rOutraCat = await buscar({ texto: '', tipo: 'video', bancos: ['acervo'], categoria: 'escritorio' });
    assert.equal(rOutraCat.itens.length, 0);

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

    // API interface/midia.mjs não vaza caminhoLocal e serve thumbnail + vídeo com Range
    const midiaApi = criarMidia({ pastaDoProjeto: () => projDir });
    const json = (res, status, data) => { res._status = status; res._data = data; };

    const resBancos = {};
    await midiaApi.rotas({ method: 'GET' }, resBancos, '/api/midia/bancos', { json, lerCorpo: async () => '{}' });
    const acervoBanco = resBancos._data.find((b) => b.id === 'acervo');
    assert.equal(acervoBanco.ligado, true);
    assert.equal(acervoBanco.totalItens, 1);
    assert.deepEqual(acervoBanco.categorias, [{ id: 'imoveis', nome: 'Imóveis', qtd: 1 }]);

    const resBusca = {};
    await midiaApi.rotas(
      { method: 'POST' },
      resBusca,
      '/api/midia/buscar',
      { json, lerCorpo: async () => JSON.stringify({ texto: '', tipo: 'video', bancos: ['acervo'], categoria: 'imoveis' }) }
    );
    assert.equal(resBusca._status, 200);
    assert.equal(resBusca._data.itens[0].caminhoLocal, undefined);
    assert.equal(resBusca._data.itens[0].url, undefined);
    assert.match(resBusca._data.itens[0].previaVideo, /^\/api\/midia\/acervo-video\/imoveis\//);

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

    // Helper para stream de vídeo
    const chamarVideo = async (rota, headers = {}) => {
      let status = 0;
      let respHeaders = {};
      const chunks = [];
      await new Promise((resolve, reject) => {
        const res = new Writable({
          write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb(); },
        });
        res.writeHead = (s, h = {}) => { status = s; respHeaders = h; };
        res.on('finish', resolve);
        res.on('error', reject);
        midiaApi.rotas({ method: 'GET', headers }, res, rota, { json, lerCorpo: async () => '{}' }).catch(reject);
      });
      return { status, headers: respHeaders, body: Buffer.concat(chunks) };
    };

    const vidFull = await chamarVideo('/api/midia/acervo-video/imoveis/apartamento-luxo-12345.mp4');
    assert.equal(vidFull.status, 200);
    assert.equal(vidFull.headers['Content-Type'], 'video/mp4');
    assert.equal(vidFull.body.toString('utf8'), 'fake-mp4-data');

    const vidRange = await chamarVideo('/api/midia/acervo-video/imoveis/apartamento-luxo-12345.mp4', { range: 'bytes=0-3' });
    assert.equal(vidRange.status, 206);
    assert.equal(vidRange.headers['Content-Range'], 'bytes 0-3/13');
    assert.equal(vidRange.body.toString('utf8'), 'fake');

    const vidBadRange = await chamarVideo('/api/midia/acervo-video/imoveis/apartamento-luxo-12345.mp4', { range: 'bytes=99-100' });
    assert.equal(vidBadRange.status, 416);

    const vidTraversal = await chamarVideo('/api/midia/acervo-video/../segredo.mp4');
    assert.equal(vidTraversal.status, 404);
  } finally {
    if (prev === undefined) delete process.env.STUDIO_ACERVO_BROLL_DIR;
    else process.env.STUDIO_ACERVO_BROLL_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});

test('3. Fábrica de Criativos lê catálogos, protege imagens/skills, gera briefing e enfileira lote A/B', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fabrica-'));
  const projRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fab-proj-'));
  const prev = process.env.STUDIO_FABRICA_DIR;
  try {
    const efDir = path.join(dir, 'efeitos-e-estilos');
    const meuDir = path.join(efDir, 'meus-estilos', '106-tour-corretor', 'imagens');
    const exDir = path.join(efDir, 'exemplos', 'img', 'v2');
    const visDir = path.join(efDir, 'exemplos', 'img', 'visuais');
    const prDir = path.join(dir, 'biblioteca-prompts-video');
    const skDir = path.join(dir, 'skills', 'regras-da-fabrica', 'references');
    const cnDir = path.join(dir, 'conhecimento', 'dna');
    for (const p of [meuDir, exDir, visDir, prDir, skDir, cnDir]) fs.mkdirSync(p, { recursive: true });

    fs.writeFileSync(path.join(meuDir, 'capa.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    fs.writeFileSync(path.join(efDir, 'meus-estilos', '106-tour-corretor', 'FICHA.json'), JSON.stringify({
      numero: 106,
      nome: 'Tour guiado com o corretor',
      funil: 'Topo -> Meio',
      o_que_e: 'Corretor recortado nos ambientes',
      quando_usar: 'Lançamentos imobiliários',
      linha: 'Imóveis premium (106–111)',
      capa: '106-tour-corretor/imagens/capa.jpg',
      imagens: ['106-tour-corretor/imagens/capa.jpg'],
      prompt_pt: 'Monte tour com ambientes.',
    }));
    fs.writeFileSync(path.join(efDir, 'CATALOGO-ESTILOS-v2.json'), JSON.stringify([
      { numero: 1, id: 'painel-comprador', nome: 'Painel do comprador', quando_usar: 'Prova real', funil: 'Meio', imagens: ['exemplos/img/v2/01.jpg'] },
    ]));
    fs.writeFileSync(path.join(efDir, 'ESTILOS-VISUAIS-V1-V50.json'), JSON.stringify([
      { numero: 'V1', nome_pt: 'Minimalismo', categoria: 'Clean', o_que_e: 'Poucos elementos', quando_usar_em_anuncio: 'Premium', imagens: ['exemplos/img/visuais/V01.jpg'] },
    ]));
    fs.writeFileSync(path.join(efDir, 'catalogo-de-efeitos.json'), JSON.stringify([
      { id: 'barras-vivo', nome: 'Barras animadas', familia: 'comparacao', relacao: 'comparar números', gatilhos: ['antes e depois'] },
    ]));
    fs.writeFileSync(path.join(prDir, 'videos.json'), JSON.stringify([
      { slug: 'reel-demo-1', author: 'demo', category: 'motion', tech_tags: ['canvas'], prompt: 'dynamic kinetic typography reveal' },
    ]));
    fs.writeFileSync(path.join(dir, 'skills', 'regras-da-fabrica', 'SKILL.md'), '---\nname: regras-da-fabrica\ndescription: "Regras principais"\n---\n# Regras\n');
    fs.writeFileSync(path.join(skDir, 'producao-midia.md'), 'Layout 4:5 e Reels.');
    fs.writeFileSync(path.join(skDir, 'publicacao.md'), 'Legenda <= 2200.');
    fs.writeFileSync(path.join(cnDir, 'DNA.md'), 'Base de exemplo.');
    process.env.STUDIO_FABRICA_DIR = dir;

    let promptRecebido = '';
    const enfileirados = [];
    const fabrica = criarFabrica({
      pastaDoProjeto: (id) => path.join(projRoot, `video-${id}`),
      editor: { iniciar: (id) => { enfileirados.push(id); return { status: 'na-fila' }; } },
      perguntarClaude: async (prompt) => {
        promptRecebido = prompt;
        return [
          'TÍTULO: Lançamento Vista Verde',
          '',
          'GANCHOS_AB:',
          'G1: Ainda pagando aluguel em 2026?',
          'G2: Você não precisa de entrada gigante.',
          'G3: Olha essa varanda gourmet no 12º andar.',
          '',
          'ROTEIRO:',
          '[0:00–0:03] Gancho inicial.',
          '[0:03–0:15] Tour pelos ambientes.',
          '',
          'PLANO_DE_EFEITOS_E_SOM:',
          'Trilha: trilha-imovel | SFX: cha-ching',
          '',
          'LEGENDA_INSTAGRAM:',
          'Conheça o Vista Verde. Comente VISITA.',
          '',
          'COPY_META_ADS:',
          'Headline: Vista Verde | Botão: Saiba mais',
        ].join('\n');
      },
      visuais: async () => ({ ESTILO_PADRAO: 'padrao' }),
      slug: (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      lerBiblioteca: () => [
        { id: 'trilha-imovel', tipo: 'musica' },
        { id: 'cha-ching', tipo: 'efeito' },
      ],
    });

    const json = (res, status, data) => { res._status = status; res._data = data; };
    const chamarGet = async (rota, rawUrl) => {
      const res = {};
      await fabrica.rotas({ method: 'GET' }, res, rota, new URL(`http://localhost${rawUrl || rota}`), { json, lerCorpo: async () => '{}' });
      return res;
    };

    const rResumo = await chamarGet('/api/fabrica/resumo');
    assert.equal(rResumo._status, 200);
    assert.equal(rResumo._data.ativo, true);
    assert.equal(rResumo._data.contagens.meusEstilos, 1);
    assert.equal(rResumo._data.contagens.formatos, 1);
    assert.equal(rResumo._data.contagens.visuais, 1);
    assert.equal(rResumo._data.contagens.efeitos, 1);
    assert.equal(rResumo._data.contagens.prompts, 1);
    assert.equal(rResumo._data.contagens.skills, 1);
    assert.equal(rResumo._data.contagens.conhecimento, 1);

    const rMeus = await chamarGet('/api/fabrica/meus-estilos', '/api/fabrica/meus-estilos?q=corretor');
    assert.equal(rMeus._data.length, 1);
    assert.match(rMeus._data[0].capaUrl, /^\/api\/fabrica\/img\/meus-estilos\//);

    const rEf = await chamarGet('/api/fabrica/efeitos', '/api/fabrica/efeitos?familia=comparacao');
    assert.equal(rEf._data.total, 1);

    const rPr = await chamarGet('/api/fabrica/prompts', '/api/fabrica/prompts?q=typography');
    assert.equal(rPr._data.total, 1);

    const rSk = await chamarGet('/api/fabrica/skills');
    assert.equal(rSk._data[0].id, 'regras-da-fabrica');

    // Imagem válida vs traversal vs extensão proibida
    let imgStatus = 0, imgHeaders = {}, imgBuf = null;
    await fabrica.rotas(
      { method: 'GET' },
      { writeHead: (s, h = {}) => { imgStatus = s; imgHeaders = h; }, end: (b) => { imgBuf = b; } },
      '/api/fabrica/img/meus-estilos/106-tour-corretor/imagens/capa.jpg',
      new URL('http://localhost/'),
      { json, lerCorpo: async () => '{}' }
    );
    assert.equal(imgStatus, 200);
    assert.equal(imgHeaders['Content-Type'], 'image/jpeg');
    assert.equal(imgBuf.length, 4);

    let badStatus = 0;
    await fabrica.rotas(
      { method: 'GET' },
      { writeHead: (s) => { badStatus = s; }, end: () => {} },
      '/api/fabrica/img/meus-estilos/../CATALOGO-ESTILOS-v2.json',
      new URL('http://localhost/'),
      { json, lerCorpo: async () => '{}' }
    );
    assert.equal(badStatus, 404);

    let extStatus = 0;
    await fabrica.rotas(
      { method: 'GET' },
      { writeHead: (s) => { extStatus = s; }, end: () => {} },
      '/api/fabrica/img/CATALOGO-ESTILOS-v2.json',
      new URL('http://localhost/'),
      { json, lerCorpo: async () => '{}' }
    );
    assert.equal(extStatus, 404);

    const rSkDoc = await chamarGet('/api/fabrica/skill/regras-da-fabrica');
    assert.equal(rSkDoc._status, 200);
    assert.match(rSkDoc._data.conteudo, /regras-da-fabrica/);

    const rSkBad = await chamarGet('/api/fabrica/skill/..%2Fsegredo');
    assert.equal(rSkBad._status, 404);

    // Gerar briefing + roteiro + copy
    const resGerar = {};
    await fabrica.rotas(
      { method: 'POST' },
      resGerar,
      '/api/fabrica/gerar',
      new URL('http://localhost/api/fabrica/gerar'),
      {
        json,
        lerCorpo: async () => JSON.stringify({
          briefing: { tema: 'Vista Verde', entrega: 'lote-ab', funil: 'Topo', zonaSegura: 'reels' },
          selecao: { meuEstiloId: '106-tour-corretor', visualId: 'V1', efeitosIds: ['barras-vivo'], skillId: 'regras-da-fabrica' },
        }),
      }
    );
    assert.equal(resGerar._status, 200);
    assert.match(promptRecebido, /Tour guiado com o corretor/);
    assert.match(promptRecebido, /Minimalismo/);
    assert.match(promptRecebido, /barras-vivo/);
    assert.match(promptRecebido, /trilha-imovel/);
    assert.match(promptRecebido, /cha-ching/);
    assert.equal(extrairGanchos(resGerar._data.secoes.ganchosAb).length, 3);
    assert.equal(extrairSecoes(resGerar._data.texto).titulo, 'Lançamento Vista Verde');

    // Produzir lote A/B (3 projetos)
    const resProd = {};
    await fabrica.rotas(
      { method: 'POST' },
      resProd,
      '/api/fabrica/produzir',
      new URL('http://localhost/api/fabrica/produzir'),
      {
        json,
        lerCorpo: async () => JSON.stringify({
          titulo: resGerar._data.secoes.titulo,
          entrega: 'lote-ab',
          ganchosAb: resGerar._data.secoes.ganchosAb,
          roteiro: resGerar._data.secoes.roteiro,
          planoEfeitos: resGerar._data.secoes.planoEfeitos,
          legendaInstagram: resGerar._data.secoes.legendaInstagram,
          copyMetaAds: resGerar._data.secoes.copyMetaAds,
          briefing: { tema: 'Vista Verde', funil: 'Topo', zonaSegura: 'reels' },
          selecao: { meuEstiloId: '106-tour-corretor', meuEstiloNome: 'Tour guiado com o corretor' },
          iniciar: true,
        }),
      }
    );
    assert.equal(resProd._status, 201);
    assert.equal(resProd._data.criados.length, 3);
    assert.equal(enfileirados.length, 3);
    const p1 = path.join(projRoot, resProd._data.criados[0].pasta);
    assert.ok(fs.existsSync(path.join(p1, 'pedido.json')));
    assert.ok(fs.existsSync(path.join(p1, 'roteiro.txt')));
    assert.ok(fs.existsSync(path.join(p1, 'fabrica-brief.json')));
    const ped1 = JSON.parse(fs.readFileSync(path.join(p1, 'pedido.json'), 'utf8'));
    assert.equal(ped1.fabrica.variacao, 'G1');
    assert.match(ped1.roteiro, /Ainda pagando aluguel em 2026\?/);
  } finally {
    if (prev === undefined) delete process.env.STUDIO_FABRICA_DIR;
    else process.env.STUDIO_FABRICA_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(projRoot, { recursive: true, force: true });
  }
});
