// Cena nativa "Duelo Antes/Depois" (duelo-split) — imobOS Studio. 100% determinística.
export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const antesItens = (Array.isArray(c.antesItens) && c.antesItens.length ? c.antesItens : ['Atendimento manual', 'Retorno lento']).slice(0, 3);
  const depoisItens = (Array.isArray(c.depoisItens) && c.depoisItens.length ? c.depoisItens : ['Atendimento em segundos', 'Processo escalável']).slice(0, 3);

  let y = A.y0 + 36 * S;
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 74 * S, larg: A.w * 0.92, linhas: 2 });
    api.escrever(m, A.cx, y, {
      cor: api.P.texto,
      corA: api.cor('acento'),
      alinha: 'center',
      anim: (k) => { const p = api.pop(t, c.ini + k * 0.06); return { a: p.a, s: p.s }; },
    });
    y += m.h + 36 * S;
  }

  const vertical = api.H >= api.W;
  const gap = 30 * S;
  const boxW = vertical ? A.w * 0.92 : (A.w * 0.94 - gap) / 2;
  const boxH = vertical ? Math.min(340 * S, (A.y1 - y - gap - 20 * S) / 2) : Math.min(460 * S, A.y1 - y - 40 * S);

  const drawPanel = (x, py, titulo, itens, cor, marker, delay) => {
    const p = api.entra(t, c.ini + delay);
    const dx = (delay < 0.3 ? -1 : 1) * p.dx * 0.5;
    g.save();
    g.globalAlpha = p.a;
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.strokeStyle = cor;
    g.lineWidth = 3 * S;
    api.retArred(x + dx, py, boxW, boxH, 26 * S);
    g.fill();
    g.stroke();

    // Faixa superior
    g.fillStyle = cor;
    api.retArred(x + dx + 26 * S, py + 24 * S, Math.min(boxW - 52 * S, 260 * S), 46 * S, 999);
    g.fill();
    g.fillStyle = '#090b10';
    g.font = `900 ${24 * S}px sans-serif`;
    g.textAlign = 'left';
    g.fillText(`${marker}  ${String(titulo).toUpperCase().slice(0, 18)}`, x + dx + 46 * S, py + 56 * S);

    // Itens
    const step = (boxH - 110 * S) / Math.max(1, itens.length);
    itens.forEach((txt, i) => {
      const ip = api.sobe(t, c.ini + delay + 0.18 + i * 0.14);
      g.save();
      g.globalAlpha = p.a * ip.a;
      g.fillStyle = api.P.texto;
      g.font = `600 ${32 * S}px sans-serif`;
      g.fillText(`${marker}  ${String(txt).slice(0, 38)}`, x + dx + 32 * S, py + 124 * S + i * step + ip.dy);
      g.restore();
    });
    g.restore();
  };

  if (vertical) {
    const x = A.cx - boxW / 2;
    drawPanel(x, y, c.antesTitulo || 'ANTES', antesItens, '#ef4444', '✕', 0.15);
    drawPanel(x, y + boxH + gap, c.depoisTitulo || 'DEPOIS', depoisItens, api.cor('acento'), '✓', 0.45);
  } else {
    const startX = A.cx - boxW - gap / 2;
    drawPanel(startX, y, c.antesTitulo || 'ANTES', antesItens, '#ef4444', '✕', 0.15);
    drawPanel(startX + boxW + gap, y, c.depoisTitulo || 'DEPOIS', depoisItens, api.cor('acento'), '✓', 0.45);
  }
}
