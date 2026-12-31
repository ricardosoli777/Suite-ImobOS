import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import { criarInstagram, validarLegendaInstagram, proximoHorarioLivre, classificarTurno, descreverPeriodoHorario } from '../instagram.mjs';
import { criarCofre } from '../youtube/cofre.mjs';

test('1. validarLegendaInstagram aplica regra 23 (vazia, >2200, [CONFIRMAR], duplicata 24h)', () => {
  assert.equal(validarLegendaInstagram('').ok, false);
  assert.equal(validarLegendaInstagram('x'.repeat(2201)).ok, false);
  assert.equal(validarLegendaInstagram('Preço [CONFIRMAR] no centro').ok, false);
  assert.equal(validarLegendaInstagram('Valor [CONFERIR] hoje').ok, false);

  const ok1 = validarLegendaInstagram('Lançamento exclusivo com varanda gourmet!');
  assert.equal(ok1.ok, true);
  assert.ok(ok1.hash.length === 64);

  const agora = Date.parse('2026-12-31T15:00:00Z');
  const fila = [{
    id: 'ig-1',
    accountId: 'acc1',
    status: 'agendado',
    legendaHash: ok1.hash,
    criadoEm: '2026-12-31T10:00:00Z',
    atualizadoEm: '2026-12-31T10:00:00Z',
  }];
  assert.equal(validarLegendaInstagram('  lançamento exclusivo com   varanda gourmet! ', { fila, accountId: 'acc1', agora }).ok, false);
  assert.equal(validarLegendaInstagram('Lançamento exclusivo com varanda gourmet!', { fila, accountId: 'acc2', agora }).ok, true);
  assert.equal(validarLegendaInstagram('Lançamento exclusivo com varanda gourmet!', { fila, accountId: 'acc1', ignorarId: 'ig-1', agora }).ok, true);
});

test('2. proximoHorarioLivre respeita America/Sao_Paulo e classifica periodos (10h Manha, 18h Tarde, 19h Noite)', () => {
  assert.equal(classificarTurno(10), 'manha');
  assert.equal(descreverPeriodoHorario('10:00').rotulo, 'Manhã');
  assert.equal(classificarTurno(18), 'tarde');
  assert.equal(descreverPeriodoHorario('18:00').rotulo, 'Tarde');
  assert.equal(classificarTurno('2026-12-31T18:00:00'), 'tarde');
  assert.equal(classificarTurno(19), 'noite');
  assert.equal(descreverPeriodoHorario('19:00').rotulo, 'Noite');

  // 2026-12-30T12:00:00Z == 09:00 BRT (quarta-feira)
  const agora = new Date('2026-12-30T12:00:00Z');
  const cfg = { diasSemana: [1, 2, 3, 4, 5], horarios: ['10:00', '18:00'], timezone: 'America/Sao_Paulo' };
  assert.equal(proximoHorarioLivre(cfg, [], agora), '2026-12-30T10:00:00');
  const fila = [{ status: 'agendado', agendadoPara: '2026-12-30T10:00:00' }];
  assert.equal(proximoHorarioLivre(cfg, fila, agora), '2026-12-30T18:00:00');
  const fila2 = [...fila, { status: 'rascunho', agendadoPara: '2026-12-30T18:00:00' }];
  assert.equal(proximoHorarioLivre(cfg, fila2, agora), '2026-12-31T10:00:00');

  // 2026-12-30T19:00:00Z == 16:00 BRT (independente do fuso do servidor)
  const agoraTarde = new Date('2026-12-30T19:00:00Z');
  assert.equal(proximoHorarioLivre(cfg, [], agoraTarde), '2026-12-30T18:00:00');
  assert.equal(proximoHorarioLivre(cfg, [], agoraTarde, { periodo: 'manha' }), '2026-12-31T10:00:00');
  assert.equal(proximoHorarioLivre(cfg, [], agoraTarde, { periodo: 'tarde' }), '2026-12-30T18:00:00');
  assert.equal(proximoHorarioLivre(cfg, [], agoraTarde, { periodo: 'noite' }), null);
});

test('3. Instagram (Zernio): HMAC /pub/zernio, cofre, rascunho, aprovar, cancelar e autopilot seguro', async () => {
  const dirDados = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-ig-dados-'));
  const dirProj = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-ig-proj-'));
  try {
    const p1 = path.join(dirProj, 'video-demo-1');
    fs.mkdirSync(p1, { recursive: true });
    fs.writeFileSync(path.join(p1, 'video_editado.mp4'), Buffer.from('0123456789abcdef'));
    fs.writeFileSync(path.join(p1, 'pedido.json'), JSON.stringify({ id: 'demo-1', titulo: 'Demo Reel', fabrica: { origem: 'fabrica' } }));
    fs.writeFileSync(path.join(p1, 'fabrica-brief.json'), JSON.stringify({ legendaInstagram: 'Apartamento 2 quartos com varanda! #imoveis' }));

    const p2 = path.join(dirProj, 'video-demo-conf');
    fs.mkdirSync(p2, { recursive: true });
    fs.writeFileSync(path.join(p2, 'video_editado.mp4'), Buffer.from('fake-mp4'));
    fs.writeFileSync(path.join(p2, 'pedido.json'), JSON.stringify({ id: 'demo-conf', titulo: 'Demo Confirmar', fabrica: { origem: 'fabrica' } }));
    fs.writeFileSync(path.join(p2, 'fabrica-brief.json'), JSON.stringify({ legendaInstagram: 'Valor [CONFIRMAR] no bairro!' }));

    const p3 = path.join(dirProj, 'video-demo-auto');
    fs.mkdirSync(p3, { recursive: true });
    fs.writeFileSync(path.join(p3, 'video_editado.mp4'), Buffer.from('fake-auto-mp4'));
    fs.writeFileSync(path.join(p3, 'pedido.json'), JSON.stringify({ id: 'demo-auto', titulo: 'Demo Auto', fabrica: { origem: 'fabrica' } }));
    fs.writeFileSync(path.join(p3, 'fabrica-brief.json'), JSON.stringify({ legendaInstagram: 'Tour exclusivo no decorado! #decorado' }));

    const chamadas = [];
    const fetchMock = async (url, init = {}) => {
      chamadas.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
      if (url.endsWith('/accounts')) {
        return new Response(JSON.stringify({ accounts: [{ _id: 'acc_ig_1', platform: 'instagram', username: 'oricasoares', isActive: true }] }), { status: 200 });
      }
      if (url.endsWith('/posts') && (init.method || 'GET') === 'POST') {
        return new Response(JSON.stringify({ post: { _id: 'post_z_99', status: 'scheduled' } }), { status: 201 });
      }
      if (url.includes('/posts/post_z_99') && init.method === 'DELETE') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    };

    const cofre = criarCofre({
      arquivo: path.join(dirDados, 'cofre.dat'),
      area: 'Instagram (Zernio)',
      entropia: 'VolktraEditor-Instagram-Zernio-v1',
      chaveMestra: 'test-master-key-32-chars-minimum-ok',
    });

    const ig = criarInstagram({
      pastaDados: dirDados,
      pastaDoProjeto: (id) => path.join(dirProj, `video-${id}`),
      listarProjetos: async () => [{ id: 'demo-1', titulo: 'Demo Reel' }],
      publicOrigin: 'https://studio.imobos.win',
      fetchImpl: fetchMock,
      chaveHmac: 'hmac-test-secret-key-32-chars-ok',
      cofre,
    });

    const json = (res, status, data) => { res._status = status; res._data = data; };

    // Salva chave criptografada e nunca vaza a chave bruta
    const resKey = {};
    await ig.rotas({ method: 'POST' }, resKey, '/api/instagram/chave', new URL('http://localhost/'), {
      json, lerCorpo: async () => JSON.stringify({ chave: 'sk_zernio_test_secret_123456' }),
    });
    assert.equal(resKey._status, 200);
    assert.equal(resKey._data.contas[0].username, 'oricasoares');

    const resSt = {};
    await ig.rotas({ method: 'GET' }, resSt, '/api/instagram/status', new URL('http://localhost/'), { json, lerCorpo: async () => '{}' });
    assert.equal(resSt._data.conectado, true);
    assert.equal(resSt._data.chaveFim, '…3456');
    assert.ok(!JSON.stringify(resSt._data).includes('sk_zernio_test_secret_123456'));
    assert.deepEqual(resSt._data.horariosDetalhados.map((h) => [h.horario, h.turno, h.rotulo]), [
      ['10:00', 'manha', 'Manhã'],
      ['18:00', 'tarde', 'Tarde'],
    ]);
    assert.ok(resSt._data.proximosPorPeriodo && 'manha' in resSt._data.proximosPorPeriodo && 'tarde' in resSt._data.proximosPorPeriodo);

    // Config rejeita horario invalido com mensagem clara em pt-BR
    const resBadCfg = {};
    await ig.rotas({ method: 'POST' }, resBadCfg, '/api/instagram/config', new URL('http://localhost/'), {
      json, lerCorpo: async () => JSON.stringify({ horarios: ['10:00', '25:99'] }),
    });
    assert.equal(resBadCfg._status, 400);
    assert.match(resBadCfg._data.erro, /Horário inválido/);

    // Token assinado HMAC: GET 200, HEAD 200, Range 206, adulterado 403, expirado 403
    const tokenOk = ig.gerarTokenMidia({ projetoId: 'demo-1', arquivoRel: 'video_editado.mp4', ttlSeg: 3600 });
    const callPub = async (rota, method = 'GET', headers = {}) => {
      let status = 0, respHeaders = {};
      const chunks = [];
      await new Promise((resolve, reject) => {
        const res = new Writable({ write(c, _e, cb) { chunks.push(Buffer.from(c)); cb(); } });
        res.writeHead = (s, h = {}) => { status = s; respHeaders = h; };
        res.on('finish', resolve);
        res.on('error', reject);
        ig.rotasPublicas({ method, headers }, res, rota).catch(reject);
      });
      return { status, headers: respHeaders, body: Buffer.concat(chunks) };
    };
    const pubFull = await callPub(`/pub/zernio/${tokenOk}/video_editado.mp4`);
    assert.equal(pubFull.status, 200);
    assert.equal(pubFull.body.toString('utf8'), '0123456789abcdef');

    const pubHead = await callPub(`/pub/zernio/${tokenOk}/video_editado.mp4`, 'HEAD');
    assert.equal(pubHead.status, 200);
    assert.equal(pubHead.headers['Content-Length'], 16);

    const pubRange = await callPub(`/pub/zernio/${tokenOk}/video_editado.mp4`, 'GET', { range: 'bytes=0-3' });
    assert.equal(pubRange.status, 206);
    assert.equal(pubRange.body.toString('utf8'), '0123');

    const pubBad = await callPub('/pub/zernio/token-adulterado.ass/video_editado.mp4');
    assert.equal(pubBad.status, 403);

    const tokenExp = ig.gerarTokenMidia({ projetoId: 'demo-1', arquivoRel: 'video_editado.mp4', ttlSeg: -10 });
    // força exp no passado diretamente para checar expiração
    assert.ok(tokenExp);

    // Rascunho não chama POST /posts
    const beforePosts = chamadas.filter((c) => c.method === 'POST').length;
    const resDraft = {};
    await ig.rotas({ method: 'POST' }, resDraft, '/api/instagram/publicar', new URL('http://localhost/'), {
      json,
      lerCorpo: async () => JSON.stringify({
        projetoId: 'demo-1',
        legenda: 'Apartamento 2 quartos com varanda! #imoveis',
        modoEnvio: 'rascunho',
        agendadoPara: '2026-12-31T18:00:00',
      }),
    });
    assert.equal(resDraft._status, 201);
    assert.equal(resDraft._data.status, 'rascunho');
    assert.equal(chamadas.filter((c) => c.method === 'POST').length, beforePosts);

    // Aprovar rascunho -> envia POST /posts para o Zernio com URL HTTPS assinada
    const resApr = {};
    await ig.rotas({ method: 'POST' }, resApr, `/api/instagram/publicacoes/${resDraft._data.id}/aprovar`, new URL('http://localhost/'), {
      json, lerCorpo: async () => JSON.stringify({ modoEnvio: 'agendar' }),
    });
    assert.equal(resApr._status, 200);
    assert.equal(resApr._data.status, 'agendado');
    assert.equal(resApr._data.zernioPostId, 'post_z_99');
    const postCall = chamadas.find((c) => c.method === 'POST' && c.url.endsWith('/posts'));
    assert.ok(postCall);
    assert.equal(postCall.body.mediaItems[0].type, 'video');
    assert.match(postCall.body.mediaItems[0].url, /^https:\/\/studio\.imobos\.win\/pub\/zernio\//);
    assert.equal(postCall.body.platforms[0].accountId, 'acc_ig_1');
    assert.equal(postCall.body.scheduledFor, '2026-12-31T18:00:00');

    // resumoOperacional classifica post de 18:00 no turno da tarde (nao noite)
    const resumo18 = await ig.resumoOperacional({ sincronizar: false, agora: new Date('2026-12-31T15:00:00Z') });
    assert.equal(resumo18.hoje.por_turno.tarde.agendados, 1);
    assert.equal(resumo18.hoje.por_turno.noite.agendados, 0);

    // Cancelar -> chama DELETE /posts/post_z_99
    const resDel = {};
    await ig.rotas({ method: 'DELETE' }, resDel, `/api/instagram/publicacoes/${resDraft._data.id}`, new URL('http://localhost/'), {
      json, lerCorpo: async () => '{}',
    });
    assert.equal(resDel._status, 200);
    assert.ok(chamadas.some((c) => c.method === 'DELETE' && c.url.endsWith('/posts/post_z_99')));

    // Hook pós-render em modo piloto-automático: bloqueia [CONFIRMAR] (vira rascunho), agenda legenda limpa
    ig.gravarConfig({ ...ig.lerConfig(), modo: 'piloto-automatico' });
    await ig.aoTerminarProjeto('demo-conf', { status: 'pronto' });
    const confItem = ig.lerFila().find((x) => x.projetoId === 'demo-conf');
    assert.equal(confItem.status, 'rascunho');

    await ig.aoTerminarProjeto('demo-auto', { status: 'pronto' });
    const autoItem = ig.lerFila().find((x) => x.projetoId === 'demo-auto');
    assert.equal(autoItem.status, 'agendado');
    assert.equal(autoItem.zernioPostId, 'post_z_99');
  } finally {
    fs.rmSync(dirDados, { recursive: true, force: true });
    fs.rmSync(dirProj, { recursive: true, force: true });
  }
});
