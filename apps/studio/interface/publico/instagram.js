// imobOS Studio — INSTAGRAM (Zernio): conexão, agenda, rascunhos e publicação automática
const IG = (() => {
  let status = null;
  let projetos = [];
  let publicacoes = [];
  let calendario = [];
  let msg = '';
  let msgTipo = '';
  let ocupado = false;

  const composer = {
    projetoId: '',
    accountId: '',
    legenda: '',
    modoEnvio: 'agendar', // rascunho | agendar | agora
    agendadoPara: '',
    compartilharNoFeed: true,
  };

  const DIAS = [[0, 'Dom'], [1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb']];
  const STATUS_ROT = { rascunho: 'Rascunho', agendado: 'Agendado', publicado: 'Publicado', erro: 'Erro', cancelado: 'Cancelado' };

  const $raiz = () => document.querySelector('#ig-raiz');
  const txt = (v) => esc(v == null ? '' : String(v));

  async function apiJson(url, opts) {
    const r = await fetch(url, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  }

  function atualizarContador() {
    const badge = document.querySelector('#contador-instagram');
    if (!badge) return;
    const pend = publicacoes.filter((p) => ['rascunho', 'agendado'].includes(p.status)).length;
    badge.textContent = pend ? String(pend) : '';
  }

  async function carregarTudo(sincronizar = false) {
    const [st, pr, pub, cal] = await Promise.all([
      apiJson('/api/instagram/status').catch(() => ({ conectado: false, contas: [], config: { modo: 'aprovacao', diasSemana: [1, 2, 3, 4, 5], horarios: ['10:00', '18:00'] }, proximoSlot: '' })),
      apiJson('/api/instagram/projetos-prontos').catch(() => []),
      apiJson(`/api/instagram/publicacoes${sincronizar ? '?sincronizar=1' : ''}`).catch(() => []),
      apiJson('/api/calendario-unificado?dias=7').catch(() => null),
    ]);
    status = st;
    projetos = Array.isArray(pr) ? pr : [];
    publicacoes = Array.isArray(pub) ? pub : [];
    calendario = Array.isArray(cal?.dias) ? cal.dias : [];
    if (!composer.accountId && st.config?.contaPadraoId) composer.accountId = st.config.contaPadraoId;
    if (!composer.agendadoPara && st.proximoSlot) composer.agendadoPara = st.proximoSlot.slice(0, 16);
    if (!composer.projetoId && projetos.length) {
      composer.projetoId = projetos[0].id;
      if (!composer.legenda) composer.legenda = projetos[0].legendaSugerida || '';
    }
    atualizarContador();
  }

  function htmlLegMeta(leg) {
    const n = String(leg || '').length;
    const conf = /\[CONFIRMAR\]|\[CONFERIR\]/i.test(leg || '');
    return {
      cls: n > 2200 || conf ? 'alerta' : '',
      html: `<span>${n} / 2200 caracteres</span><span>${conf ? '⚠ Remova [CONFIRMAR]/[CONFERIR] antes de enviar' : (n > 2200 ? '⚠ Acima do limite' : '')}</span>`,
    };
  }

  function desenhar() {
    const raiz = $raiz();
    if (!raiz) return;
    const st = status || { conectado: false, contas: [], config: {} };
    const cfg = st.config || {};
    const contas = st.contas || [];
    const meta = htmlLegMeta(composer.legenda);
    const diasSel = new Set(cfg.diasSemana || [1, 2, 3, 4, 5]);
    const horariosTxt = (cfg.horarios || ['10:00', '18:00']).join(', ');

    raiz.innerHTML = `
      <div class="ig-card-cab" style="margin-bottom:14px">
        <div>
          <h1 style="margin:0">Instagram <em>(Zernio)</em></h1>
          <p class="sub" style="margin:2px 0 0">Agendamento e publicação automática de Reels e carrosséis direto do Studio, usando sua chave Zernio criptografada.</p>
        </div>
        <button type="button" class="botao fantasma" id="ig-sync">↻ Atualizar status</button>
      </div>

      <div class="ig-topo-grade">
        <div class="ig-card">
          <div class="ig-card-cab">
            <h2>1. Conexão Zernio</h2>
            <span class="ig-badge ${st.conectado ? 'ok' : 'erro'}">${st.conectado ? `Conectado (${txt(st.chaveFim || '')})` : 'Desconectado'}</span>
          </div>
          ${st.conectado
            ? `${contas.length ? contas.map((c) => `
                <div class="ig-conta">
                  <div><b>@${txt(c.username || c.id)}</b><div class="dica" style="margin:0">${c.isActive ? 'Conta ativa no Zernio' : 'Verifique no painel Zernio'}</div></div>
                  <button type="button" class="botao ${cfg.contaPadraoId === c.id ? '' : 'fantasma'}" data-ig-conta="${txt(c.id)}">${cfg.contaPadraoId === c.id ? '✓ Conta padrão' : 'Usar padrão'}</button>
                </div>`).join('') : '<p class="dica" style="margin:0">Nenhuma conta Instagram encontrada nesta chave.</p>'}
              <div class="ig-acoes">
                <button type="button" class="botao fantasma" id="ig-recarregar-contas">↻ Atualizar contas</button>
              </div>
              <details class="ig-detalhes">
                <summary>Trocar ou remover chave Zernio</summary>
                <div class="ig-chave-linha">
                  <input class="campo" type="password" id="ig-chave" placeholder="Nova chave Zernio (sk_...)" autocomplete="off">
                  <button type="button" class="botao" id="ig-salvar-chave">Testar e salvar</button>
                  <button type="button" class="botao fantasma" id="ig-apagar-chave">Remover</button>
                </div>
              </details>`
            : `<p class="dica" style="margin:0">Cole sua chave de API do Zernio (a mesma que você usa no DMFlow). Ela é validada e guardada no cofre criptografado do servidor.</p>
               <div class="ig-chave-linha">
                 <input class="campo" type="password" id="ig-chave" placeholder="Cole a chave Zernio aqui" autocomplete="off">
                 <button type="button" class="botao" id="ig-salvar-chave">Testar e salvar</button>
               </div>`}
        </div>

        <div class="ig-card">
          <div class="ig-card-cab">
            <h2>2. Modo e calendário</h2>
            <span class="ig-badge ${cfg.modo === 'piloto-automatico' ? 'agendado' : 'rascunho'}">${cfg.modo === 'piloto-automatico' ? 'Piloto automático' : 'Aprovação prévia'}</span>
          </div>
          <div class="ig-campo">
            <label for="ig-modo">Quando um criativo da Fábrica terminar de renderizar:</label>
            <select class="campo" id="ig-modo">
              <option value="aprovacao" ${cfg.modo !== 'piloto-automatico' ? 'selected' : ''}>Salvar como rascunho para aprovação (recomendado)</option>
              <option value="piloto-automatico" ${cfg.modo === 'piloto-automatico' ? 'selected' : ''}>Piloto automático — agendar direto no próximo horário livre</option>
            </select>
          </div>
          <div class="ig-campo">
            <label>Dias permitidos</label>
            <div class="ig-dias" id="ig-dias">
              ${DIAS.map(([n, r]) => `<button type="button" class="ig-dia ${diasSel.has(n) ? 'sel' : ''}" data-dia="${n}">${r}</button>`).join('')}
            </div>
          </div>
          <div class="ig-form-linha">
            <div class="ig-campo">
              <label for="ig-horarios">Horários (HH:mm, vírgula)</label>
              <input class="campo" id="ig-horarios" value="${txt(horariosTxt)}" placeholder="10:00, 18:00">
            </div>
            <div class="ig-campo">
              <label>Próximo horário livre</label>
              <div class="ig-conta" style="padding:8px 12px"><b>${txt((st.proximoSlot || '').replace('T', ' ').slice(0, 16) || '—')}</b></div>
            </div>
          </div>
          <div class="ig-acoes">
            <button type="button" class="botao" id="ig-salvar-cfg">Salvar regras de agenda</button>
          </div>
        </div>
      </div>

      ${calendario.length ? `
        <div class="ig-card" style="margin-bottom:16px">
          <div class="ig-card-cab">
            <h2>Calendário semanal (IG · YT Shorts · Drive)</h2>
            <span class="dica" style="margin:0">Próximos ${calendario.length} dias</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px">
            ${calendario.map((dia) => `
              <div style="padding:9px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.02);font-size:12px">
                <div style="font-weight:700;margin-bottom:4px">${txt(dia.rotulo || dia.data)}</div>
                <div>IG: ${dia.instagram.publicados}p · ${dia.instagram.agendados}a · ${dia.instagram.rascunhos}r</div>
                <div>YT: ${dia.youtube.prontos}p · ${dia.youtube.fila}f</div>
                <div>Drive: ${dia.drive}</div>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

      <div class="ig-card" style="margin-bottom:16px">
        <div class="ig-card-cab">
          <h2>3. Agendar ou publicar agora</h2>
          <span class="dica" style="margin:0">${projetos.length} projeto(s) pronto(s)</span>
        </div>
        ${projetos.length ? `
          <div class="ig-form-linha">
            <div class="ig-campo">
              <label for="ig-proj">Vídeo ou Carrossel pronto</label>
              <select class="campo" id="ig-proj">
                ${projetos.map((p) => `<option value="${txt(p.id)}" ${composer.projetoId === p.id ? 'selected' : ''}>${p.tipoMidia === 'carrossel' ? '🖼' : '🎬'} ${txt(p.titulo)} (${p.tipoMidia === 'carrossel' ? `${p.qtdArquivos} slides` : 'Reel MP4'})</option>`).join('')}
              </select>
            </div>
            <div class="ig-campo">
              <label for="ig-acc">Conta Instagram</label>
              <select class="campo" id="ig-acc">
                ${contas.length ? contas.map((c) => `<option value="${txt(c.id)}" ${composer.accountId === c.id ? 'selected' : ''}>@${txt(c.username || c.id)}</option>`).join('') : '<option value="">Conecte o Zernio acima</option>'}
              </select>
            </div>
          </div>
          <div class="ig-campo">
            <label for="ig-legenda">Legenda do Instagram (orgânica)</label>
            <textarea class="campo" id="ig-legenda" placeholder="Escreva a legenda com CTA e hashtags (até 2.200 caracteres)">${txt(composer.legenda)}</textarea>
            <div class="ig-meta-leg ${meta.cls}" id="ig-leg-meta">${meta.html}</div>
          </div>
          <div class="ig-form-linha">
            <div class="ig-campo">
              <label for="ig-modo-envio">Ação</label>
              <select class="campo" id="ig-modo-envio">
                <option value="rascunho" ${composer.modoEnvio === 'rascunho' ? 'selected' : ''}>Salvar como rascunho (não envia ainda)</option>
                <option value="agendar" ${composer.modoEnvio === 'agendar' ? 'selected' : ''}>Agendar no Instagram via Zernio</option>
                <option value="agora" ${composer.modoEnvio === 'agora' ? 'selected' : ''}>Publicar agora no Instagram</option>
              </select>
            </div>
            <div class="ig-campo">
              <label for="ig-data">Data e hora (${txt(cfg.timezone || 'America/Sao_Paulo')})</label>
              <input class="campo" type="datetime-local" id="ig-data" value="${txt(composer.agendadoPara)}" ${composer.modoEnvio === 'agora' ? 'disabled' : ''}>
            </div>
          </div>
          <div class="ig-acoes">
            <button type="button" class="botao" id="ig-enviar" ${ocupado ? 'disabled' : ''}>${ocupado ? '<span class="girando"></span> Enviando…' : (composer.modoEnvio === 'rascunho' ? 'Salvar rascunho' : composer.modoEnvio === 'agora' ? '⚡ Publicar agora' : '📅 Agendar no Instagram')}</button>
            <div class="ig-msg ${msgTipo}">${txt(msg)}</div>
          </div>` : '<p class="dica" style="margin:0">Nenhum vídeo ou carrossel finalizado ainda. Produza um na Fábrica de Criativos ou em Meus vídeos para publicar aqui.</p>'}
      </div>

      <div class="ig-card">
        <div class="ig-card-cab">
          <h2>4. Fila e histórico (${publicacoes.length})</h2>
        </div>
        ${publicacoes.length ? `<div class="ig-fila">${publicacoes.map((it) => `
          <div class="ig-item">
            <div>
              <div class="ig-item-tit">
                <b>${txt(it.titulo)}</b>
                <span class="ig-badge ${txt(it.status)}">${txt(STATUS_ROT[it.status] || it.status)}</span>
                <span class="ig-badge">${it.tipoMidia === 'carrossel' ? 'Carrossel' : 'Reel'}</span>
              </div>
              <div class="ig-item-meta">
                ${it.username ? `@${txt(it.username)} · ` : ''}
                ${it.agendadoPara ? `Horário: ${txt(it.agendadoPara.replace('T', ' ').slice(0, 16))} · ` : ''}
                ${it.zernioPostId ? `Zernio ID: <code>${txt(it.zernioPostId)}</code>` : 'Ainda não enviado ao Zernio'}
              </div>
              <p class="ig-item-leg">${txt(it.legenda)}</p>
              ${it.erro ? `<div class="ig-item-erro">Erro: ${txt(it.erro)}</div>` : ''}
            </div>
            <div class="ig-item-acoes">
              ${it.status === 'rascunho' || it.status === 'erro'
                ? `<button type="button" class="botao" data-ig-aprovar="${txt(it.id)}" data-modo="agendar">✓ Aprovar e agendar</button>
                   <button type="button" class="botao fantasma" data-ig-aprovar="${txt(it.id)}" data-modo="agora">⚡ Publicar agora</button>`
                : ''}
              <button type="button" class="botao fantasma" data-ig-del="${txt(it.id)}">${it.status === 'agendado' ? 'Cancelar' : 'Remover'}</button>
            </div>
          </div>`).join('')}</div>` : '<p class="dica" style="margin:0">Nenhuma publicação ou rascunho na fila ainda.</p>'}
      </div>`;

    ligarEventos(raiz);
  }

  function ligarEventos(raiz) {
    raiz.querySelector('#ig-sync')?.addEventListener('click', async () => {
      await carregarTudo(true); desenhar();
    });
    raiz.querySelector('#ig-salvar-chave')?.addEventListener('click', async () => {
      const chave = (raiz.querySelector('#ig-chave')?.value || '').trim();
      if (!chave) { msg = 'Cole a chave do Zernio primeiro.'; msgTipo = 'erro'; desenhar(); return; }
      try {
        await apiJson('/api/instagram/chave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave }) });
        msg = 'Chave Zernio validada e salva no cofre!'; msgTipo = 'ok';
        await carregarTudo(false); desenhar();
      } catch (e) { msg = e.message; msgTipo = 'erro'; desenhar(); }
    });
    raiz.querySelector('#ig-apagar-chave')?.addEventListener('click', async () => {
      if (typeof confirmar === 'function' && !await confirmar('Remover a chave Zernio do cofre do Studio?')) return;
      await apiJson('/api/instagram/chave', { method: 'DELETE' });
      msg = 'Chave removida.'; msgTipo = '';
      await carregarTudo(false); desenhar();
    });
    raiz.querySelector('#ig-recarregar-contas')?.addEventListener('click', async () => {
      try {
        await apiJson('/api/instagram/contas');
        msg = 'Contas Instagram atualizadas.'; msgTipo = 'ok';
        await carregarTudo(false); desenhar();
      } catch (e) { msg = e.message; msgTipo = 'erro'; desenhar(); }
    });
    raiz.querySelectorAll('[data-ig-conta]').forEach((b) => {
      b.onclick = async () => {
        await apiJson('/api/instagram/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contaPadraoId: b.dataset.igConta }) });
        composer.accountId = b.dataset.igConta;
        await carregarTudo(false); desenhar();
      };
    });
    raiz.querySelector('#ig-dias')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dia]'); if (!b) return;
      b.classList.toggle('sel');
    });
    raiz.querySelector('#ig-salvar-cfg')?.addEventListener('click', async () => {
      const dias = [...raiz.querySelectorAll('#ig-dias .ig-dia.sel')].map((b) => Number(b.dataset.dia));
      const horarios = String(raiz.querySelector('#ig-horarios')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
      const modo = raiz.querySelector('#ig-modo')?.value || 'aprovacao';
      try {
        await apiJson('/api/instagram/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modo, diasSemana: dias, horarios }),
        });
        msg = 'Regras de agenda salvas!'; msgTipo = 'ok';
        await carregarTudo(false); desenhar();
      } catch (e) { msg = e.message; msgTipo = 'erro'; desenhar(); }
    });

    raiz.querySelector('#ig-proj')?.addEventListener('change', (e) => {
      composer.projetoId = e.target.value;
      const p = projetos.find((x) => x.id === composer.projetoId);
      if (p) composer.legenda = p.legendaSugerida || '';
      desenhar();
    });
    raiz.querySelector('#ig-acc')?.addEventListener('change', (e) => { composer.accountId = e.target.value; });
    raiz.querySelector('#ig-modo-envio')?.addEventListener('change', (e) => { composer.modoEnvio = e.target.value; desenhar(); });
    raiz.querySelector('#ig-data')?.addEventListener('change', (e) => { composer.agendadoPara = e.target.value; });
    raiz.querySelector('#ig-legenda')?.addEventListener('input', (e) => {
      composer.legenda = e.target.value;
      const meta = htmlLegMeta(composer.legenda);
      const box = raiz.querySelector('#ig-leg-meta');
      if (box) { box.className = 'ig-meta-leg ' + meta.cls; box.innerHTML = meta.html; }
    });

    raiz.querySelector('#ig-enviar')?.addEventListener('click', async () => {
      if (composer.modoEnvio === 'agora' && typeof confirmar === 'function' && !await confirmar('Publicar AGORA no Instagram? Esta ação envia o post ao vivo pelo Zernio.')) return;
      ocupado = true; msg = 'Processando…'; msgTipo = ''; desenhar();
      try {
        const agendadoPara = composer.modoEnvio === 'agora' ? '' : (composer.agendadoPara ? (composer.agendadoPara.length === 16 ? composer.agendadoPara + ':00' : composer.agendadoPara) : '');
        await apiJson('/api/instagram/publicar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projetoId: composer.projetoId,
            accountId: composer.accountId,
            legenda: composer.legenda,
            modoEnvio: composer.modoEnvio,
            agendadoPara,
            compartilharNoFeed: composer.compartilharNoFeed,
          }),
        });
        msg = composer.modoEnvio === 'rascunho' ? 'Rascunho salvo!' : composer.modoEnvio === 'agora' ? 'Publicado no Instagram!' : 'Agendado no Instagram!';
        msgTipo = 'ok';
        await carregarTudo(false);
      } catch (e) { msg = e.message; msgTipo = 'erro'; }
      finally { ocupado = false; desenhar(); }
    });

    raiz.querySelectorAll('[data-ig-aprovar]').forEach((b) => {
      b.onclick = async () => {
        const modo = b.dataset.modo;
        if (modo === 'agora' && typeof confirmar === 'function' && !await confirmar('Aprovar e publicar AGORA no Instagram?')) return;
        try {
          await apiJson(`/api/instagram/publicacoes/${encodeURIComponent(b.dataset.igAprovar)}/aprovar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ modoEnvio: modo }),
          });
          msg = modo === 'agora' ? 'Post publicado!' : 'Post aprovado e agendado no Zernio!';
          msgTipo = 'ok';
          await carregarTudo(false); desenhar();
        } catch (e) { msg = e.message; msgTipo = 'erro'; desenhar(); }
      };
    });

    raiz.querySelectorAll('[data-ig-del]').forEach((b) => {
      b.onclick = async () => {
        if (typeof confirmar === 'function' && !await confirmar('Cancelar / remover este item da fila?')) return;
        try {
          await apiJson(`/api/instagram/publicacoes/${encodeURIComponent(b.dataset.igDel)}`, { method: 'DELETE' });
          await carregarTudo(false); desenhar();
        } catch (e) { msg = e.message; msgTipo = 'erro'; desenhar(); }
      };
    });
  }

  async function abrir() {
    await carregarTudo(false);
    desenhar();
  }

  async function abrirComProjeto(projetoId) {
    await carregarTudo(false);
    const p = projetos.find((x) => x.id === projetoId);
    if (p) {
      composer.projetoId = p.id;
      composer.legenda = p.legendaSugerida || '';
    }
    if (typeof irPara === 'function') irPara('instagram');
    else desenhar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { carregarTudo(false).catch(() => {}); });
  else carregarTudo(false).catch(() => {});

  return { abrir, abrirComProjeto };
})();
