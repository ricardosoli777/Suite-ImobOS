import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DRIVE_SCOPE, criarGDrive, resolverDestinoDrive } from '../gdrive.mjs';

function criarCofreMemoria(inicial = {}) {
  const map = new Map(Object.entries(inicial));
  return {
    ler: async (k) => (map.has(k) ? map.get(k) : ''),
    gravar: async (k, v) => { map.set(k, String(v)); },
    apagar: async (k) => { map.delete(k); },
    _map: map,
  };
}

function mockRes() {
  const out = { status: 0, headers: {}, body: null, raw: '' };
  return {
    out,
    writeHead(code, headers = {}) { out.status = code; out.headers = headers; },
    end(data = '') {
      out.raw = String(data || '');
      try { out.body = JSON.parse(out.raw); } catch { out.body = out.raw; }
    },
  };
}

test('resolverDestinoDrive separa vídeos por estilo e carrosséis em pasta própria', () => {
  const cfg = { pastaRaiz: 'imobOS Studio', pastaVideos: 'Vídeos', pastaCarrosseis: 'Carrosséis', organizarPorEstilo: true };
  assert.deepEqual(
    resolverDestinoDrive({ titulo: 'Tour Torre Sul', fabrica: { meuEstiloNome: 'Noir Executivo' } }, 'video', cfg).caminho,
    ['imobOS Studio', 'Vídeos', 'Noir Executivo']
  );
  assert.deepEqual(
    resolverDestinoDrive({ titulo: 'Dica 1', estilo: 'Minimalista' }, 'video', cfg).caminho,
    ['imobOS Studio', 'Vídeos', 'Minimalista']
  );
  assert.deepEqual(
    resolverDestinoDrive({ titulo: 'Dica 2', estilo: 'Minimalista' }, 'video', { ...cfg, organizarPorEstilo: false }).caminho,
    ['imobOS Studio', 'Vídeos']
  );
  assert.deepEqual(
    resolverDestinoDrive({ titulo: '5 Erros: Comprar Imóvel/SP' }, 'carrossel', cfg).caminho,
    ['imobOS Studio', 'Carrosséis', '5 Erros Comprar Imóvel SP']
  );
});

test('OAuth PKCE Google Drive usa escopo drive.file e nunca vaza segredos no status', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-oauth-'));
  const cofre = criarCofreMemoria();
  const gd = criarGDrive({
    pastaDados: dir,
    pastaDoProjeto: () => dir,
    publicOrigin: 'https://studio.imobos.win',
    cofre,
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'ya29.segredo-access', refresh_token: '1//segredo-refresh', expires_in: 3600 }), { status: 200 });
      }
      if (u.includes('/drive/v3/about')) {
        return new Response(JSON.stringify({ user: { emailAddress: 'rica@imobos.win', displayName: 'Ricardo' } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    },
  });

  const json = (res, code, obj) => { res.writeHead(code); res.end(JSON.stringify(obj)); };

  const r1 = mockRes();
  await gd.rotas({ method: 'POST' }, r1, '/api/gdrive/credenciais', null, {
    json,
    lerCorpo: async () => JSON.stringify({ clientId: '12345.apps.googleusercontent.com', clientSecret: 'GOCSPX-segredo-999' }),
  });
  assert.equal(r1.out.status, 200);

  const r2 = mockRes();
  await gd.rotas({ method: 'POST' }, r2, '/api/gdrive/conectar', null, { json, lerCorpo: async () => '{}' });
  assert.equal(r2.out.status, 200);
  const authUrl = new URL(r2.out.body.url);
  assert.equal(authUrl.searchParams.get('scope'), DRIVE_SCOPE);
  const state = authUrl.searchParams.get('state');
  assert.ok(state);

  const r3 = mockRes();
  const cbUrl = new URL(`https://studio.imobos.win/oauth/drive/callback?state=${encodeURIComponent(state)}&code=auth-code-123`);
  await gd.rotas({ method: 'GET', url: cbUrl.pathname + cbUrl.search }, r3, '/oauth/drive/callback', cbUrl, { json, lerCorpo: async () => '' });
  assert.equal(r3.out.status, 200);
  assert.match(r3.out.raw, /Google Drive conectado/);

  const r4 = mockRes();
  await gd.rotas({ method: 'GET' }, r4, '/api/gdrive/status', null, { json, lerCorpo: async () => '{}' });
  assert.equal(r4.out.status, 200);
  assert.equal(r4.out.body.conectado, true);
  assert.equal(r4.out.body.contaEmail, 'rica@imobos.win');
  const rawStatus = JSON.stringify(r4.out.body);
  for (const secret of ['GOCSPX-segredo-999', 'ya29.segredo-access', '1//segredo-refresh']) {
    assert.equal(rawStatus.includes(secret), false);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('sincronizarProjeto cria árvore de pastas com cache, faz upload resumable e PATCH em duplicata', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-sync-'));
  const projDir = path.join(dir, 'video-p1');
  fs.mkdirSync(projDir, { recursive: true });
  fs.writeFileSync(path.join(projDir, 'pedido.json'), JSON.stringify({ id: 'p1', titulo: 'Apartamento Vista Mar', fabrica: { meuEstiloNome: 'Editorial Luxo' } }));
  fs.writeFileSync(path.join(projDir, 'video_editado.mp4'), Buffer.from('fake-mp4-bytes'));
  fs.writeFileSync(path.join(projDir, 'roteiro.txt'), 'Roteiro original');
  fs.writeFileSync(path.join(projDir, 'fabrica-brief.json'), JSON.stringify({ legendaInstagram: 'Legenda teste' }));

  const cofre = criarCofreMemoria({
    'client-id': 'cid',
    'client-secret': 'csec',
    'refresh-token': 'rtok',
    'access-token': 'atok',
    'access-exp': String(Date.now() + 3600_000),
  });

  let seq = 0;
  const files = new Map();
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    calls.push({ method, u });

    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
      const q = decodeURIComponent(new URL(u).searchParams.get('q') || '');
      const nameMatch = q.match(/name='([^']+)'/);
      const name = nameMatch ? nameMatch[1] : '';
      const parentMatch = q.match(/'([^']+)' in parents/);
      const parent = parentMatch ? parentMatch[1] : 'root';
      const found = [...files.values()].filter((f) => f.name === name && f.parent === parent);
      return new Response(JSON.stringify({ files: found }), { status: 200 });
    }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?') && method === 'POST') {
      const body = JSON.parse(init.body);
      const id = `folder_${++seq}`;
      const parent = body.parents?.[0] || 'root';
      files.set(id, { id, name: body.name, parent });
      return new Response(JSON.stringify({ id, name: body.name }), { status: 200 });
    }
    if (u.startsWith('https://www.googleapis.com/upload/drive/v3/files') && (method === 'POST' || method === 'PATCH')) {
      const body = JSON.parse(init.body);
      const existingId = method === 'PATCH' ? u.match(/files\/([^?]+)/)?.[1] : null;
      const targetId = existingId || `file_${++seq}`;
      const parent = existingId ? (files.get(existingId)?.parent || 'root') : (body.parents?.[0] || 'root');
      files.set(targetId, { id: targetId, name: body.name, parent });
      return new Response('', {
        status: 200,
        headers: { Location: `https://upload.local/${targetId}?method=${method}` },
      });
    }
    if (u.startsWith('https://upload.local/') && method === 'PUT') {
      const id = u.match(/upload\.local\/([^?]+)/)?.[1];
      const f = files.get(id);
      return new Response(JSON.stringify({ id, name: f.name, webViewLink: `https://drive.google.com/file/d/${id}` }), { status: 200 });
    }
    return new Response('unexpected', { status: 500 });
  };

  const gd = criarGDrive({
    pastaDados: path.join(dir, 'gdrive'),
    pastaDoProjeto: (id) => (id === 'p1' ? projDir : null),
    cofre,
    fetchImpl,
  });

  // 1º envio cria 3 pastas (imobOS Studio / Vídeos / Editorial Luxo) + 3 arquivos (mp4, roteiro, legenda)
  const r1 = await gd.sincronizarProjeto('p1', { origem: 'auto' });
  assert.equal(r1.ok, true);
  assert.equal(r1.registro.pastaDestino, 'imobOS Studio / Vídeos / Editorial Luxo');
  assert.equal(r1.registro.arquivosEnviados.length, 3);
  const createdFolders1 = calls.filter((c) => c.method === 'POST' && c.u.startsWith('https://www.googleapis.com/drive/v3/files?')).length;
  assert.equal(createdFolders1, 3);

  // Reenvio forçado reaproveita cache das pastas e usa PATCH para os arquivos existentes
  calls.length = 0;
  const r2 = await gd.sincronizarProjeto('p1', { origem: 'manual', forcar: true });
  assert.equal(r2.ok, true);
  const createdFolders2 = calls.filter((c) => c.method === 'POST' && c.u.startsWith('https://www.googleapis.com/drive/v3/files?')).length;
  const patchUploads = calls.filter((c) => c.method === 'PATCH' && c.u.includes('/upload/drive/v3/files/')).length;
  assert.equal(createdFolders2, 0);
  assert.equal(patchUploads, 3);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('limparProjetosAntigosConfirmados remove apenas mídia pesada após backup confirmado e ignora projetos em uso', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-clean-'));
  const gdDir = path.join(dir, 'gdrive');
  fs.mkdirSync(gdDir, { recursive: true });
  const oldProj = path.join(dir, 'video-old');
  const busyProj = path.join(dir, 'video-busy');
  fs.mkdirSync(oldProj, { recursive: true });
  fs.mkdirSync(busyProj, { recursive: true });
  fs.writeFileSync(path.join(oldProj, 'pedido.json'), '{}');
  fs.writeFileSync(path.join(oldProj, 'roteiro.txt'), 'ok');
  fs.writeFileSync(path.join(oldProj, 'video_editado.mp4'), Buffer.alloc(2048));
  fs.writeFileSync(path.join(busyProj, 'video_editado.mp4'), Buffer.alloc(2048));
  const oldTime = new Date('2026-12-01T12:00:00Z');
  fs.utimesSync(oldProj, oldTime, oldTime);
  fs.utimesSync(busyProj, oldTime, oldTime);
  fs.writeFileSync(path.join(gdDir, 'historico.json'), JSON.stringify([
    { projetoId: 'old', status: 'enviado', driveFolderUrl: 'https://drive.google.com/drive/folders/123', pastaDestino: 'imobOS Studio / Vídeos', criadoEm: oldTime.toISOString() },
    { projetoId: 'busy', status: 'enviado', driveFolderUrl: 'https://drive.google.com/drive/folders/456', pastaDestino: 'imobOS Studio / Vídeos', criadoEm: oldTime.toISOString() },
  ]));

  const gd = criarGDrive({
    pastaDados: gdDir,
    pastaDoProjeto: (id) => path.join(dir, `video-${id}`),
    cofre: criarCofreMemoria(),
    obterProjetosEmUso: () => new Set(['busy']),
  });
  const res = gd.limparProjetosAntigosConfirmados({ dias: 14, agoraMs: Date.parse('2026-12-31T12:00:00Z') });
  assert.equal(res.projetosLimpos, 1);
  assert.equal(res.arquivosRemovidos, 1);
  assert.equal(res.bytesLiberados, 2048);
  assert.equal(fs.existsSync(path.join(oldProj, 'video_editado.mp4')), false);
  assert.equal(fs.existsSync(path.join(oldProj, 'pedido.json')), true);
  assert.equal(fs.existsSync(path.join(oldProj, 'roteiro.txt')), true);
  assert.equal(fs.existsSync(path.join(oldProj, 'drive-backup.json')), true);
  assert.equal(fs.existsSync(path.join(busyProj, 'video_editado.mp4')), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('enviarMateriaisCriativo e resolverDestinoDrive usam pasta dedicada por criativo', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-criativo-'));
  const bookPath = path.join(dir, 'book-sao-bernardo.pdf');
  fs.writeFileSync(bookPath, Buffer.from('%PDF-1.4 fake'));

  const cfg = { pastaRaiz: 'imobOS Studio', pastaVideos: 'Vídeos', pastaCarrosseis: 'Carrosséis', pastaCriativos: 'Criativos', organizarPorEstilo: true };
  const destVid = resolverDestinoDrive({ titulo: 'Vídeo 1', fabrica: { driveCriativo: { pastaNome: 'Empreendimento São Bernardo', driveFolderId: 'fld_sb' } } }, 'video', cfg);
  assert.deepEqual(destVid.caminho, ['imobOS Studio', 'Criativos', 'Empreendimento São Bernardo']);
  assert.equal(destVid.driveFolderId, 'fld_sb');

  const destCar = resolverDestinoDrive({ titulo: 'Carrossel 1', driveCriativo: { pastaNome: 'Empreendimento São Bernardo', driveFolderId: 'fld_sb' } }, 'carrossel', cfg);
  assert.deepEqual(destCar.caminho, ['imobOS Studio', 'Criativos', 'Empreendimento São Bernardo']);
  assert.equal(destCar.driveFolderId, 'fld_sb');

  const cofre = criarCofreMemoria({
    'client-id': 'cid',
    'client-secret': 'csec',
    'refresh-token': 'rtok',
    'access-token': 'atok',
    'access-exp': String(Date.now() + 3600_000),
  });
  let seq = 0;
  const files = new Map();
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
      const q = decodeURIComponent(new URL(u).searchParams.get('q') || '');
      const name = (q.match(/name='([^']+)'/) || [])[1] || '';
      const parent = (q.match(/'([^']+)' in parents/) || [])[1] || 'root';
      const found = [...files.values()].filter((f) => f.name === name && f.parent === parent);
      return new Response(JSON.stringify({ files: found }), { status: 200 });
    }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files?') && method === 'POST') {
      const body = JSON.parse(init.body);
      const id = `folder_${++seq}`;
      files.set(id, { id, name: body.name, parent: body.parents?.[0] || 'root' });
      return new Response(JSON.stringify({ id, name: body.name }), { status: 200 });
    }
    if (u.startsWith('https://www.googleapis.com/upload/drive/v3/files') && (method === 'POST' || method === 'PATCH')) {
      const body = JSON.parse(init.body);
      const id = `file_${++seq}`;
      files.set(id, { id, name: body.name, parent: body.parents?.[0] || 'root' });
      return new Response('', { status: 200, headers: { Location: `https://upload.local/${id}` } });
    }
    if (u.startsWith('https://upload.local/') && method === 'PUT') {
      const id = u.match(/upload\.local\/([^?]+)/)?.[1];
      const f = files.get(id);
      return new Response(JSON.stringify({ id, name: f.name, webViewLink: `https://drive.google.com/file/d/${id}` }), { status: 200 });
    }
    return new Response('unexpected', { status: 500 });
  };

  const gd = criarGDrive({ pastaDados: path.join(dir, 'gd'), pastaDoProjeto: () => dir, cofre, fetchImpl });
  const r = await gd.enviarMateriaisCriativo({
    nomeCriativo: 'Empreendimento São Bernardo',
    arquivos: [{ nome: 'book-sao-bernardo.pdf', filePath: bookPath }],
  });
  assert.equal(r.ok, true);
  assert.equal(r.pastaDestino, 'imobOS Studio / Criativos / Empreendimento São Bernardo');
  assert.deepEqual(r.arquivosEnviados, ['book-sao-bernardo.pdf']);
  const names = [...files.values()].map((f) => f.name);
  assert.ok(names.includes('Criativos'));
  assert.ok(names.includes('Empreendimento São Bernardo'));
  assert.ok(names.includes('Materiais'));
  assert.ok(names.includes('book-sao-bernardo.pdf'));
  fs.rmSync(dir, { recursive: true, force: true });
});
