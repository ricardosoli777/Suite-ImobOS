// Cena nativa "Cartela EVA" (cartela-eva) — imobOS Studio. 100% determinística.
export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const elapsed = Math.max(0, t - c.ini);
  const cy = A.cy - 30 * S;

  if (c.etiqueta) {
    const p = api.pop(t, c.ini + 0.05);
    const txt = String(c.etiqueta).toUpperCase().slice(0, 22);
    g.save();
    g.globalAlpha = p.a;
    g.font = `800 ${26 * S}px sans-serif`;
    const bw = g.measureText(txt).width + 48 * S;
    const bh = 52 * S;
    g.translate(A.cx, cy - 230 * S);
    g.scale(Math.max(0.01, p.s), Math.max(0.01, p.s));
    g.fillStyle = api.cor('acento');
    api.retArred(-bw / 2, -bh / 2, bw, bh, 999);
    g.fill();
    g.fillStyle = '#09090b';
    g.textAlign = 'center';
    g.fillText(txt, 0, 9 * S);
    g.restore();
  }

  let baseBottom = cy + 60 * S;
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 96 * S, larg: A.w * 0.9, linhas: 4 });
    const yTopo = cy - m.h / 2;
    api.escrever(m, A.cx, yTopo, {
      cor: api.P.texto,
      corA: api.cor('acento'),
      alinha: 'center',
      anim: (k) => { const p = api.pop(t, c.ini + 0.14 + k * 0.08); return { a: p.a, s: p.s }; },
    });
    baseBottom = yTopo + m.h;
  }

  // Barra de sublinhado animada
  const sweep = api.easeOut(api.clamp((elapsed - 0.35) / 0.55));
  const lineW = A.w * 0.56 * sweep;
  g.save();
  g.fillStyle = api.cor('acento');
  api.retArred(A.cx - lineW / 2, baseBottom + 28 * S, Math.max(0, lineW), 10 * S, 999);
  g.fill();
  g.restore();

  if (c.subtitulo) {
    const p = api.sobe(t, c.ini + 0.45);
    g.save();
    g.globalAlpha = p.a * 0.85;
    g.fillStyle = api.P.texto;
    g.font = `500 ${36 * S}px sans-serif`;
    g.textAlign = 'center';
    g.fillText(String(c.subtitulo).slice(0, 64), A.cx, baseBottom + 94 * S + p.dy);
    g.restore();
  }
}
