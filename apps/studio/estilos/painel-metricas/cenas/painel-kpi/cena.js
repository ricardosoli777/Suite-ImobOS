// Cena nativa "Painel KPI" (painel-kpi) — imobOS Studio. 100% determinística (tudo depende de t).
export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const elapsed = Math.max(0, t - c.ini);
  const itens = (Array.isArray(c.itens) && c.itens.length ? c.itens : [
    { rotulo: 'Leads qualificados', valor: 120, delta: '+24%', pct: 0.78 },
    { rotulo: 'Visitas agendadas', valor: 34, delta: '+15%', pct: 0.62 },
  ]).slice(0, 3);

  let y = A.y0 + 36 * S;
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 76 * S, larg: A.w * 0.92, linhas: 2 });
    api.escrever(m, A.cx, y, {
      cor: api.P.texto,
      corA: api.cor('acento'),
      alinha: 'center',
      anim: (k) => { const p = api.pop(t, c.ini + k * 0.06); return { a: p.a, s: p.s }; },
    });
    y += m.h + 20 * S;
  }
  if (c.subtitulo) {
    g.save();
    const p = api.sobe(t, c.ini + 0.15);
    g.globalAlpha = p.a * 0.75;
    g.fillStyle = api.P.texto;
    g.font = `500 ${32 * S}px sans-serif`;
    g.textAlign = 'center';
    g.fillText(String(c.subtitulo), A.cx, y + p.dy + 26 * S);
    g.restore();
    y += 58 * S;
  }

  const gap = 28 * S;
  const availH = Math.max(240 * S, A.y1 - y - 30 * S);
  const cardH = Math.min(250 * S, (availH - gap * (itens.length - 1)) / itens.length);
  const cardW = A.w * 0.92;
  const cardX = A.cx - cardW / 2;

  itens.forEach((it, idx) => {
    const t0 = c.ini + 0.22 + idx * 0.18;
    const p = api.sobe(t, t0);
    const prog = api.easeOut(api.clamp((elapsed - (0.22 + idx * 0.18)) / 0.9));
    const cy = y + idx * (cardH + gap) + p.dy;

    g.save();
    g.globalAlpha = p.a;
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 2 * S;
    api.retArred(cardX, cy, cardW, cardH, 24 * S);
    g.fill();
    g.stroke();

    // Rótulo
    g.fillStyle = 'rgba(248,250,252,0.72)';
    g.font = `600 ${28 * S}px sans-serif`;
    g.textAlign = 'left';
    g.fillText(String(it.rotulo || ''), cardX + 32 * S, cy + 52 * S);

    // Selo delta
    if (it.delta) {
      const badgeTxt = String(it.delta);
      g.font = `700 ${24 * S}px sans-serif`;
      const bw = g.measureText(badgeTxt).width + 32 * S;
      const bx = cardX + cardW - bw - 28 * S;
      const by = cy + 28 * S;
      const neg = badgeTxt.trim().startsWith('-');
      g.fillStyle = neg ? 'rgba(239,68,68,0.18)' : 'rgba(34,197,94,0.18)';
      g.strokeStyle = neg ? '#ef4444' : api.cor('acento');
      api.retArred(bx, by, bw, 42 * S, 999);
      g.fill();
      g.stroke();
      g.fillStyle = neg ? '#fca5a5' : api.cor('acento');
      g.textAlign = 'center';
      g.fillText(badgeTxt, bx + bw / 2, by + 29 * S);
    }

    // Valor com count-up
    const rawNum = Number(it.valor);
    const displayNum = Number.isFinite(rawNum)
      ? (Number.isInteger(rawNum) ? Math.round(rawNum * prog) : (rawNum * prog).toFixed(1).replace('.', ','))
      : String(it.valor || '');
    const fullVal = `${it.prefixo || ''}${displayNum}${it.sufixo || ''}`;
    g.fillStyle = api.P.texto;
    g.font = `900 ${74 * S}px sans-serif`;
    g.textAlign = 'left';
    g.fillText(fullVal, cardX + 32 * S, cy + cardH - 58 * S);

    // Barra de progresso
    const pct = api.clamp(Number(it.pct ?? 0.72));
    const barX = cardX + 32 * S;
    const barY = cy + cardH - 34 * S;
    const barW = cardW - 64 * S;
    g.fillStyle = 'rgba(255,255,255,0.10)';
    api.retArred(barX, barY, barW, 12 * S, 999);
    g.fill();
    g.fillStyle = idx % 2 ? api.cor('acento2') : api.cor('acento');
    api.retArred(barX, barY, Math.max(10 * S, barW * pct * prog), 12 * S, 999);
    g.fill();
    g.restore();
  });
}
