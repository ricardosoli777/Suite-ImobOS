// Cena nativa "Barras com Vencedor" (barras-vencedor) — imobOS Studio. 100% determinística.
export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const elapsed = Math.max(0, t - c.ini);
  const barras = (Array.isArray(c.barras) && c.barras.length ? c.barras : [
    { rotulo: 'Atendimento 2 min', valor: 34, texto: '34%', vencedor: true },
    { rotulo: 'Atendimento 1 h', valor: 14, texto: '14%' },
    { rotulo: 'Dia seguinte', valor: 5, texto: '5%' },
  ]).slice(0, 5);
  const maxVal = Math.max(1, ...barras.map((b) => Number(b.valor) || 0));

  let y = A.y0 + 36 * S;
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 74 * S, larg: A.w * 0.92, linhas: 2 });
    api.escrever(m, A.cx, y, {
      cor: api.P.texto,
      corA: api.cor('acento'),
      alinha: 'center',
      anim: (k) => { const p = api.pop(t, c.ini + k * 0.06); return { a: p.a, s: p.s }; },
    });
    y += m.h + 46 * S;
  }

  const rowH = Math.min(138 * S, Math.max(88 * S, (A.y1 - y - 40 * S) / barras.length));
  const areaX = A.cx - (A.w * 0.9) / 2;
  const areaW = A.w * 0.9;

  barras.forEach((b, i) => {
    const d0 = 0.18 + i * 0.16;
    const p = api.sobe(t, c.ini + d0);
    const grow = api.easeOut(api.clamp((elapsed - d0) / 0.85));
    const ratio = api.clamp((Number(b.valor) || 0) / maxVal);
    const ry = y + i * rowH + p.dy;
    const win = Boolean(b.vencedor) || ((Number(b.valor) || 0) === maxVal && !barras.some((x) => x.vencedor));

    g.save();
    g.globalAlpha = p.a;
    g.fillStyle = api.P.texto;
    g.font = `700 ${30 * S}px sans-serif`;
    g.textAlign = 'left';
    g.fillText(`${String(b.rotulo || '')}${win ? '  ★' : ''}`, areaX, ry + 32 * S);

    g.fillStyle = win ? api.cor('acento2') : 'rgba(248,250,252,0.85)';
    g.font = `900 ${32 * S}px sans-serif`;
    g.textAlign = 'right';
    g.fillText(String(b.texto ?? b.valor ?? ''), areaX + areaW, ry + 32 * S);

    const trackY = ry + 48 * S;
    const trackH = 34 * S;
    g.fillStyle = 'rgba(255,255,255,0.09)';
    api.retArred(areaX, trackY, areaW, trackH, 999);
    g.fill();

    g.fillStyle = win ? api.cor('acento2') : api.cor('acento');
    api.retArred(areaX, trackY, Math.max(16 * S, areaW * ratio * grow), trackH, 999);
    g.fill();
    g.restore();
  });
}
