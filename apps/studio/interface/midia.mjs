// =====================================================================================
// VolktraEditor — BANCO DE MÍDIA LIVRE na tela (motor\midia.mjs faz a busca e o download)
//   GET    /api/midia/bancos              bancos, se estão ligados (chave cadastrada) e como pegar a chave
//   POST   /api/midia/chave               { banco, chave } → testa no banco e guarda no cofre do Windows
//   DELETE /api/midia/chave/<banco>       apaga a chave (rota própria)
//   POST   /api/midia/buscar              { texto, tipo: foto|video, orientacao, bancos } → { itens, avisos }
//   POST   /api/midia/baixar              { projeto, banco, id } → baixa para projetos\video-<projeto>\materiais\ (+ creditos.txt)
// O servidor só baixa o que ELE MESMO achou numa busca (a tela manda banco + id, nunca um endereço).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { BANCOS, buscar, baixar, lerChaves, gravarChave, apagarChave, testarChave, pastaAcervoBroll, resumoAcervoBroll } from '../motor/midia.mjs';

export function criarMidia({ pastaDoProjeto, log = () => {} }) {
  const achados = new Map(); // "banco:id" → item (das últimas buscas)
  const lembrar = (itens) => { for (const it of itens) achados.set(`${it.banco}:${it.id}`, it); while (achados.size > 3000) achados.delete(achados.keys().next().value); };

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!rota.startsWith('/api/midia/')) return false;
    const corpo = async () => JSON.parse((await lerCorpo(req, 100_000)) || '{}');
    try {
      if (rota === '/api/midia/bancos' && req.method === 'GET') {
        const ch = await lerChaves().catch(() => ({}));
        const resumo = resumoAcervoBroll();
        json(res, 200, Object.entries(BANCOS).map(([id, b]) => ({
          id,
          nome: b.nome,
          precisaChave: b.chave,
          ligado: id === 'acervo' ? resumo.ativo : (!b.chave || !!ch[id]),
          tipos: b.tipos,
          site: b.site,
          comoPegar: b.comoPegar || '',
          licenca: b.licenca,
          chaveFim: ch[id] ? '…' + String(ch[id]).slice(-4) : null,
          ...(id === 'acervo' ? { totalItens: resumo.total, categorias: resumo.categorias } : {}),
        })));
        return true;
      }
      const mt = rota.match(/^\/api\/midia\/acervo-thumb\/([^/]+)\/([^/]+)$/);
      if (mt && req.method === 'GET') {
        const baseDir = pastaAcervoBroll();
        const cat = decodeURIComponent(mt[1]);
        const file = decodeURIComponent(mt[2]);
        if (!baseDir || !/^[a-z0-9-]+$/i.test(cat) || !/^[a-z0-9._-]+\.jpg$/i.test(file)) {
          res.writeHead(404); res.end(); return true;
        }
        const thumbsRoot = path.resolve(baseDir, '.thumbs');
        const target = path.resolve(thumbsRoot, cat, file);
        if (!target.startsWith(thumbsRoot + path.sep) || !fs.existsSync(target)) {
          res.writeHead(404); res.end(); return true;
        }
        const data = fs.readFileSync(target);
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Content-Length': data.length });
        res.end(data);
        return true;
      }
      const mv = rota.match(/^\/api\/midia\/acervo-video\/([^/]+)\/([^/]+)$/);
      if (mv && req.method === 'GET') {
        const baseDir = pastaAcervoBroll();
        let cat = '', file = '';
        try { cat = decodeURIComponent(mv[1]); file = decodeURIComponent(mv[2]); } catch { res.writeHead(400); res.end(); return true; }
        if (!baseDir || !/^[a-z0-9-]+$/i.test(cat) || !/^[a-z0-9._-]+\.mp4$/i.test(file)) {
          res.writeHead(404); res.end(); return true;
        }
        const root = path.resolve(baseDir);
        const target = path.resolve(root, cat, file);
        if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) {
          res.writeHead(404); res.end(); return true;
        }
        const stat = fs.statSync(target);
        const total = stat.size;
        const range = String(req.headers?.range || '');
        if (range) {
          const rm = range.match(/^bytes=(\d*)-(\d*)$/);
          if (!rm) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            res.end(); return true;
          }
          let start = rm[1] === '' ? 0 : parseInt(rm[1], 10);
          let end = rm[2] === '' ? total - 1 : parseInt(rm[2], 10);
          if (rm[1] === '' && rm[2] !== '') {
            const suffix = parseInt(rm[2], 10);
            start = Math.max(0, total - suffix);
            end = total - 1;
          }
          if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= total || end < start) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            res.end(); return true;
          }
          end = Math.min(end, total - 1);
          res.writeHead(206, {
            'Content-Type': 'video/mp4',
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': end - start + 1,
            'Cache-Control': 'private, max-age=3600',
          });
          fs.createReadStream(target, { start, end }).pipe(res);
          return true;
        }
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Length': total,
          'Cache-Control': 'private, max-age=3600',
        });
        fs.createReadStream(target).pipe(res);
        return true;
      }
      if (rota === '/api/midia/chave' && req.method === 'POST') {
        const d = await corpo();
        if (!BANCOS[d.banco]?.chave) return json(res, 400, { erro: 'Esse banco não usa chave.' }), true;
        const chave = String(d.chave || '').trim();
        if (chave.length < 8) return json(res, 400, { erro: 'Cole a chave inteira.' }), true;
        const t = await testarChave(d.banco, chave);
        if (!t.ok) return json(res, 400, { erro: t.erro }), true;
        await gravarChave(d.banco, chave); log(`Banco de mídia: chave do ${BANCOS[d.banco].nome} cadastrada`);
        json(res, 200, { ok: true }); return true;
      }
      const m = rota.match(/^\/api\/midia\/chave\/([a-z]+)$/);
      if (m && req.method === 'DELETE') { await apagarChave(m[1]); json(res, 200, { ok: true }); return true; }
      if (rota === '/api/midia/buscar' && req.method === 'POST') {
        const d = await corpo();
        const bancosReq = Array.isArray(d.bancos) && d.bancos.length ? d.bancos : null;
        const qtdPadrao = bancosReq && bancosReq.length === 1 && bancosReq[0] === 'acervo' ? 48 : 15;
        const r = await buscar({
          texto: d.texto,
          tipo: d.tipo === 'video' ? 'video' : 'foto',
          orientacao: ['vertical', 'horizontal'].includes(d.orientacao) ? d.orientacao : 'qualquer',
          bancos: bancosReq,
          categoria: typeof d.categoria === 'string' ? d.categoria.trim() : '',
          qtd: Math.max(6, Math.min(150, +d.qtd || qtdPadrao)),
        });
        lembrar(r.itens);
        json(res, 200, { ...r, itens: r.itens.map(({ url, caminhoLocal, ...resto }) => resto) }); return true; // endereços internos ficam só no servidor
      }
      if (rota === '/api/midia/baixar' && req.method === 'POST') {
        const d = await corpo();
        const it = achados.get(`${d.banco}:${d.id}`);
        if (!it) return json(res, 400, { erro: 'Busque de novo e escolha outra vez (o resultado expirou).' }), true;
        const P = pastaDoProjeto(String(d.projeto || ''));
        if (!P || !fs.existsSync(P)) return json(res, 404, { erro: 'Esse vídeo não existe mais.' }), true;
        const r = await baixar(it, P); log(`Banco de mídia: ${r.arquivo} → ${d.projeto}`);
        json(res, 200, r); return true;
      }
    } catch (e) { json(res, 400, { erro: e.message }); return true; }
    return false;
  }
  return { rotas };
}
