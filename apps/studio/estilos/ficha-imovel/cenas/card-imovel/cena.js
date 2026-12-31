// Cena nativa "Card de Imóvel" (card-imovel) — imobOS Studio. 100% determinística.
export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const detalhes = (Array.isArray(c.detalhes) && c.detalhes.length ? c.detalhes : ['120 m²', '3 dorms', '2 vagas']).slice(0, 4);
  const cardW = A.w * 0.92;
  const cardH = Math.min(760 * S, A.h * 0.78);
  const cardX = A.cx - cardW / 2;
  const cardY = A.cy - cardH / 2;

  const pCard = api.pop(t, c.ini + 0.05);
  g.save();
  g.globalAlpha = pCard.a;
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.strokeStyle = 'rgba(245,158,11,0.45)';
  g.lineWidth = 3 * S;
  api.retArred(cardX, cardY, cardW, cardH, 32 * S);
  g.fill();
  g.stroke();

  let y = cardY + 58 * S;

  if (c.bairro) {
    const bTxt = String(c.bairro).toUpperCase().slice(0, 28);
    g.font = `800 ${24 * S}px sans-serif`;
    const bw = g.measureText(bTxt).width + 44 * S;
    g.fillStyle = 'rgba(245,158,11,0.18)';
    g.strokeStyle = api.cor('acento');
    g.lineWidth = 2 * S;
    api.retArred(A.cx - bw / 2, y, bw, 46 * S, 999);
    g.fill();
    g.stroke();
    g.fillStyle = api.cor('acento');
    g.textAlign = 'center';
    g.fillText(bTxt, A.cx, y + 32 * S);
    y += 82 * S;
  }

  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 66 * S, larg: cardW - 68 * S, linhas: 3 });
    api.escrever(m, A.cx, y, {
      cor: api.P.texto,
      corA: api.cor('acento'),
      alinha: 'center',
      anim: (k) => { const p = api.pop(t, c.ini + 0.16 + k * 0.06); return { a: p.a, s: p.s }; },
    });
    y += m.h + 44 * S;
  }

  if (c.preco) {
    const pp = api.sobe(t, c.ini + 0.34);
    g.save();
    g.globalAlpha = pCard.a * pp.a;
    g.fillStyle = api.cor('acento');
    g.font = `900 ${78 * S}px sans-serif`;
    g.textAlign = 'center';
    g.fillText(String(c.preco).slice(0, 24), A.cx, y + 66 * S + pp.dy);
    g.restore();
    y += 118 * S;
  }

  // Chips técnicos
  const cols = Math.min(2, detalhes.length);
  const chipGap = 18 * S;
  const chipW = (cardW - 84 * S - chipGap * (cols - 1)) / cols;
  const chipH = 68 * S;
  detalhes.forEach((txt, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = cardX + 42 * S + col * (chipW + chipGap);
    const cy = y + row * (chipH + chipGap);
    const dp = api.pop(t, c.ini + 0.44 + i * 0.09);
    g.save();
    g.globalAlpha = pCard.a * dp.a;
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 2 * S;
    api.retArred(cx, cy, chipW, chipH, 18 * S);
    g.fill();
    g.stroke();
    g.fillStyle = api.P.texto;
    g.font = `700 ${28 * S}px sans-serif`;
    g.textAlign = 'center';
    g.fillText(String(txt).slice(0, 22), cx + chipW / 2, cy + 44 * S);
    g.restore();
  });

  if (c.cta) {
    const cp = api.pop(t, c.ini + 0.68);
    const ctaTxt = String(c.cta).slice(0, 30);
    g.save();
    g.globalAlpha = pCard.a * cp.a;
    g.font = `800 ${30 * S}px sans-serif`;
    const bw = Math.min(cardW - 84 * S, g.measureText(ctaTxt).width + 72 * S);
    const by = cardY + cardH - 102 * S;
    g.fillStyle = api.cor('acento2');
    api.retArred(A.cx - bw / 2, by, bw, 66 * S, 999);
    g.fill();
    g.fillStyle = '#090b10';
    g.textAlign = 'center';
    g.fillText(ctaTxt, A.cx, by + 44 * S);
    g.restore();
  }
  g.restore();
}
