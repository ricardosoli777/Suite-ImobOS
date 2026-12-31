import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarInstagram } from '../instagram.mjs';
import { criarRadarCron, parseAtomYouTube, pontuarReferencia } from '../radar-cron.mjs';

test('parseAtomYouTube extrai videoId, views e likes do feed oficial', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
    <author><name>Canal Imóveis</name></author>
    <entry>
      <yt:videoId>abc123XYZ00</yt:videoId>
      <title>Apartamento de alto padrão com vista mar</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ00"/>
      <published>2026-12-30T10:00:00+00:00</published>
      <media:group>
        <media:description>Tour completo de lançamento de luxo.</media:description>
        <media:community>
          <media:starRating count="4500"/>
          <media:statistics views="1250000"/>
        </media:community>
      </media:group>
    </entry>
  </feed>`;
  const items = parseAtomYouTube(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].refKey, 'yt:abc123XYZ00');
  assert.equal(items[0].views, 1250000);
  assert.equal(items[0].likes, 4500);
  assert.equal(items[0].canal, 'Canal Imóveis');
});

test('pontuarReferencia filtra por engajamento mínimo e palavras do perfil', () => {
  const refAlta = { plataforma: 'YouTube', titulo: 'Lançamento alto padrão em SP', descricao: 'Tour imóvel', canal: 'Top', views: 800000, likes: 30000, outlier: 4.2 };
  const refFora = { plataforma: 'YouTube', titulo: 'Receita de bolo de chocolate', descricao: 'Culinária', canal: 'Cozinha', views: 2000000, likes: 80000, outlier: 5.0 };
  const refBaixa = { plataforma: 'YouTube', titulo: 'Dica rápida de imóvel', descricao: '', canal: 'Corretor', views: 1200, likes: 40, outlier: 0.5 };

  const cfg = { minViews: 100000, minOutlier: 2, palavrasChavePerfil: 'imóvel, alto padrão, lançamento' };
  const a = pontuarReferencia(refAlta, cfg);
  const b = pontuarReferencia(refFora, cfg);
  const c = pontuarReferencia(refBaixa, cfg);
  assert.equal(a.elegivel, true);
  assert.equal(b.elegivel, false);
  assert.equal(c.elegivel, false);
  assert.ok(a.scoreEngajamento > c.scoreEngajamento);
});

test('criarRadarCron coleta Atom, deduplica, recria roteiro autoral e respeita maxPorDia', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-test-'));
  const projetosDir = path.join(dir, 'projetos');
  fs.mkdirSync(projetosDir, { recursive: true });
  let iniciados = [];
  const radar = criarRadarCron({
    pastaDados: path.join(dir, 'radar'),
    pastaDoProjeto: (id) => path.join(projetosDir, `video-${id}`),
    editor: {
      resumoFila: () => ({ rodando: false, aguardando: 0 }),
      iniciar: (id) => { iniciados.push(id); return { status: 'editando' }; },
    },
    perguntarIA: async () => [
      'TÍTULO',
      '3 erros ao comprar apartamento de luxo',
      '',
      'ROTEIRO',
      'Gancho rápido de 3 segundos sobre alto padrão.',
      '',
      'LEGENDA INSTAGRAM',
      'Antes de visitar um apartamento de alto padrão, confira esses 3 pontos.\n\nComente QUERO para saber mais.\n#imoveis #altopadrao',
      '',
      'PLANO VISUAL',
      'Cortes rápidos 9:16 com tipografia forte.',
    ].join('\n'),
    fetchImpl: async () => ({
      ok: true,
      text: async () => `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
        <author><name>Ref Canal</name></author>
        <entry>
          <yt:videoId>vidViral001</yt:videoId>
          <title>Segredo dos imóveis de alto padrão</title>
          <link rel="alternate" href="https://www.youtube.com/watch?v=vidViral001"/>
          <published>2026-12-30T10:00:00Z</published>
          <media:statistics views="1500000"/>
          <media:starRating count="40000"/>
        </entry>
      </feed>`,
    }),
    agora: () => new Date('2026-12-31T12:00:00Z'), // 09:00 BRT
  });

  radar.gravarConfig({
    ...radar.lerConfig(),
    ativo: true,
    modoPublicacao: 'aprovacao',
    maxPorDia: 1,
    minViews: 100000,
    palavrasChavePerfil: 'imóveis, alto padrão',
    fontes: [{ id: 'f1', tipo: 'youtube-canal', valor: 'UC1234567890123456789012', rotulo: 'Ref Canal', ativo: true }],
  });

  const r1 = await radar.executarCiclo({ origem: 'cron', slotKey: '2026-12-31 08:30' });
  assert.equal(r1.ok, true);
  assert.equal(iniciados.length, 1);
  const pasta = path.join(projetosDir, `video-${r1.registro.projetoId}`);
  const pedido = JSON.parse(fs.readFileSync(path.join(pasta, 'pedido.json'), 'utf8'));
  assert.equal(pedido.instagramAuto, true);
  assert.equal(pedido.radar.modoPublicacao, 'aprovacao');
  assert.ok(fs.existsSync(path.join(pasta, 'roteiro.txt')));
  assert.ok(fs.existsSync(path.join(pasta, 'fabrica-brief.json')));

  // Limite diário bloqueia segundo ciclo no mesmo dia
  const r2 = await radar.executarCiclo({ origem: 'cron', slotKey: '2026-12-31 16:30' });
  assert.equal(r2.ok, false);
  assert.match(r2.motivo, /Limite diário/);

  // Manual encontra só referência já usada -> não duplica
  const r3 = await radar.executarCiclo({ origem: 'manual' });
  assert.equal(r3.ok, false);
  assert.match(r3.motivo, /já foram recriadas/);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('instagram.resumoOperacional classifica turnos manhã/tarde/noite em Brasília', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-resumo-'));
  const memCofre = {
    ler: async () => 'zernio-key-secreta-12345',
    gravar: async () => {},
    apagar: async () => {},
  };
  const ig = criarInstagram({
    pastaDados: dir,
    pastaDoProjeto: () => dir,
    publicOrigin: 'https://studio.imobos.win',
    cofre: memCofre,
  });
  ig.gravarConfig({ ...ig.lerConfig(), contaPadraoId: 'acc1', contaPadraoUser: 'oricasoares', modo: 'aprovacao' });
  fs.writeFileSync(path.join(dir, 'fila.json'), JSON.stringify([
    { id: 'p1', projetoId: 'v1', titulo: 'Manhã Reel', tipoMidia: 'reel', status: 'publicado', agendadoPara: '2026-12-31T09:30:00' },
    { id: 'p2', projetoId: 'v2', titulo: 'Tarde Carrossel', tipoMidia: 'carrossel', status: 'agendado', agendadoPara: '2026-12-31T15:00:00' },
    { id: 'p3', projetoId: 'v3', titulo: 'Rascunho Noite', tipoMidia: 'reel', status: 'rascunho', agendadoPara: '2026-12-31T19:00:00' },
  ]));

  const res = await ig.resumoOperacional({ sincronizar: false, agora: new Date('2026-12-31T18:00:00Z') }); // 15:00 BRT
  assert.equal(res.conectado_instagram, true);
  assert.equal(res.conta_instagram, 'oricasoares');
  assert.equal(res.hoje_data, '2026-12-31');
  assert.equal(res.turno_atual, 'tarde');
  assert.equal(res.hoje.por_turno.manha.publicados, 1);
  assert.equal(res.hoje.por_turno.tarde.agendados, 1);
  assert.equal(res.hoje.por_turno.noite.rascunhos, 1);
  assert.equal(JSON.stringify(res).includes('zernio-key-secreta-12345'), false);

  fs.rmSync(dir, { recursive: true, force: true });
});
