/* imobOS Studio — Tela Radar de Alto Engajamento & Cron Job */
window.RADAR = (() => {
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const TIPO_LBL = {
    'youtube-canal': 'Canal YouTube',
    'youtube-busca': 'Busca Outliers YT',
    'instagram-perfil': 'Perfil IG (Meta)',
    'link-publico': 'Link público',
    'pauta': 'Pauta própria',
  };

  let estado = {
    config: null,
    historico: [],
    proximaExecucao: null,
    criadosHoje: 0,
    rodando: false,
    refsTeste: null,
    avisosTeste: [],
    metaBusinessDiscovery: { conectado: false, igBusinessIdMascara: '' },
    catalogoFabrica: { meusEstilos: [], formatos: [], skills: [] },
    calendario: [],
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function req(url, opts = {}) {
    const r = await fetch(url, {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `HTTP ${r.status}`);
    return d;
  }

  function msg(id, texto, tipo = '') {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = texto || '';
    el.className = `rd-msg ${tipo}`;
  }

  async function carregar() {
    const [d, fab, cal] = await Promise.all([
      req('/api/radar/status'),
      req('/api/fabrica/catalogo').catch(() => null),
      req('/api/calendario-unificado?dias=7').catch(() => null),
    ]);
    estado = {
      ...estado,
      ...d,
      catalogoFabrica: fab ? {
        meusEstilos: Array.isArray(fab.meusEstilos) ? fab.meusEstilos : [],
        formatos: Array.isArray(fab.formatos) ? fab.formatos : [],
        skills: Array.isArray(fab.skills) ? fab.skills : [],
      } : estado.catalogoFabrica,
      calendario: Array.isArray(cal?.dias) ? cal.dias : [],
    };
    const cont = document.getElementById('contador-radar');
    if (cont) cont.textContent = d.config?.ativo ? `${d.criadosHoje}/${d.config.maxPorDia}` : '';
    render();
  }

  function lerConfigForm() {
    const cfg = estado.config || {};
    const dias = [...document.querySelectorAll('#rd-dias .rd-dia.sel')].map((b) => Number(b.dataset.dia));
    const horarios = String(document.getElementById('rd-horarios')?.value || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));
    return {
      ativo: Boolean(document.getElementById('rd-ativo')?.checked),
      modoPublicacao: document.getElementById('rd-modo')?.value || 'aprovacao',
      formato: document.getElementById('rd-formato')?.value || 'alternar',
      diasSemana: dias.length ? dias : [1, 2, 3, 4, 5],
      horarios: horarios.length ? horarios : ['08:30', '16:30'],
      maxPorDia: Number(document.getElementById('rd-max-dia')?.value || 2),
      minViews: Number(document.getElementById('rd-min-views')?.value || 0),
      minOutlier: Number(document.getElementById('rd-min-outlier')?.value || 0),
      palavrasChavePerfil: document.getElementById('rd-keywords')?.value || '',
      nicho: document.getElementById('rd-nicho')?.value || '',
      publico: document.getElementById('rd-publico')?.value || '',
      tom: document.getElementById('rd-tom')?.value || '',
      chamada: document.getElementById('rd-chamada')?.value || '',
      youtubeUploadAutomatico: Boolean(document.getElementById('rd-yt-auto')?.checked),
      receitaFabrica: {
        ...(cfg.receitaFabrica || {}),
        meuEstiloId: document.getElementById('rd-rec-estilo')?.value || '',
        formatoId: document.getElementById('rd-rec-formato')?.value || '',
        skillId: document.getElementById('rd-rec-skill')?.value || '',
      },
      fontes: cfg.fontes || [],
    };
  }

  async function salvarConfig() {
    try {
      msg('rd-msg-cfg', 'Salvando agenda…');
      const next = lerConfigForm();
      const d = await req('/api/radar/config', { method: 'POST', body: JSON.stringify(next) });
      estado.config = d.config;
      estado.proximaExecucao = d.proximaExecucao;
      render();
      msg('rd-msg-cfg', 'Agenda e filtros salvos.', 'ok');
    } catch (e) {
      msg('rd-msg-cfg', e.message, 'erro');
    }
  }

  async function adicionarFonte() {
    const tipo = document.getElementById('rd-src-tipo')?.value || 'youtube-canal';
    const valor = String(document.getElementById('rd-src-valor')?.value || '').trim();
    const rotulo = String(document.getElementById('rd-src-rotulo')?.value || '').trim() || valor;
    if (!valor) { msg('rd-msg-src', 'Preencha o canal, busca, link ou pauta.', 'erro'); return; }
    const fontes = [...(estado.config?.fontes || []), { id: `src-${Date.now().toString(36)}`, tipo, valor, rotulo, ativo: true }];
    try {
      const d = await req('/api/radar/config', { method: 'POST', body: JSON.stringify({ ...lerConfigForm(), fontes }) });
      estado.config = d.config;
      render();
      msg('rd-msg-src', 'Fonte adicionada.', 'ok');
    } catch (e) {
      msg('rd-msg-src', e.message, 'erro');
    }
  }

  async function removerFonte(id) {
    const fontes = (estado.config?.fontes || []).filter((f) => f.id !== id);
    try {
      const d = await req('/api/radar/config', { method: 'POST', body: JSON.stringify({ fontes }) });
      estado.config = d.config;
      render();
    } catch (e) {
      msg('rd-msg-src', e.message, 'erro');
    }
  }

  async function testarFontes() {
    try {
      msg('rd-msg-src', 'Buscando referências de alto engajamento…');
      const d = await req('/api/radar/testar-fontes', { method: 'POST', body: '{}' });
      estado.refsTeste = d.referencias || [];
      estado.avisosTeste = d.avisos || [];
      render();
      msg('rd-msg-src', `${d.elegiveis} de ${d.total} referência(s) atingiram o corte de engajamento e perfil.`, d.elegiveis ? 'ok' : '');
    } catch (e) {
      msg('rd-msg-src', e.message, 'erro');
    }
  }

  async function executarAgora() {
    try {
      msg('rd-msg-cfg', 'Rodando ciclo do Radar (buscando referência e gerando roteiro autoral)…');
      const d = await req('/api/radar/executar', { method: 'POST', body: '{}' });
      await carregar();
      msg('rd-msg-cfg', `Criativo enfileirado: ${d.registro?.titulo || 'ok'}.`, 'ok');
    } catch (e) {
      await carregar().catch(() => {});
      msg('rd-msg-cfg', e.message, 'erro');
    }
  }

  async function apagarHistorico(id) {
    try {
      await req(`/api/radar/historico/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await carregar();
    } catch (e) {
      msg('rd-msg-cfg', e.message, 'erro');
    }
  }

  function render() {
    const raiz = document.getElementById('rd-raiz');
    if (!raiz || !estado.config) return;
    const cfg = estado.config;
    const fontes = cfg.fontes || [];
    const hist = estado.historico || [];

    raiz.innerHTML = `
      <div class="yt-topo">
        <div>
          <h1>Radar &amp; <em>Cron</em></h1>
          <p class="sub">Rastreia conteúdos públicos de alto engajamento alinhados ao seu perfil, recria roteiro + legenda 100% autorais e envia para a fila do Studio e Instagram (Zernio).</p>
        </div>
        <div>
          <span class="rd-badge ${cfg.ativo ? 'ativo' : ''}">${cfg.ativo ? 'Cron ATIVO' : 'Cron PAUSADO'}</span>
        </div>
      </div>

      <div class="rd-grade">
        <div class="rd-card">
          <div class="rd-cab">
            <h2>Agenda automática (Brasília)</h2>
            <span class="rd-badge">${estado.proximaExecucao ? `Próxima: ${esc(estado.proximaExecucao)}` : 'Sem próxima execução'}</span>
          </div>
          <label class="rd-switch">
            <input type="checkbox" id="rd-ativo" ${cfg.ativo ? 'checked' : ''}>
            Ativar criação automática nos horários abaixo
          </label>
          <label class="rd-switch">
            <input type="checkbox" id="rd-yt-auto" ${cfg.youtubeUploadAutomatico ? 'checked' : ''}>
            Enviar vídeos prontos automaticamente para a fila do YouTube Shorts
          </label>
          <div class="rd-form-2">
            <div class="rd-campo">
              <label>Publicação no Instagram</label>
              <select class="campo" id="rd-modo">
                <option value="aprovacao" ${cfg.modoPublicacao === 'aprovacao' ? 'selected' : ''}>Aprovação prévia (rascunho seguro)</option>
                <option value="piloto-automatico" ${cfg.modoPublicacao === 'piloto-automatico' ? 'selected' : ''}>Piloto automático (agenda via Zernio)</option>
              </select>
            </div>
            <div class="rd-campo">
              <label>Formato das peças</label>
              <select class="campo" id="rd-formato">
                <option value="alternar" ${cfg.formato === 'alternar' ? 'selected' : ''}>Alternar Reel e Carrossel</option>
                <option value="video" ${cfg.formato === 'video' ? 'selected' : ''}>Só Reel / Short (9:16)</option>
                <option value="carrossel" ${cfg.formato === 'carrossel' ? 'selected' : ''}>Só Carrossel (4:5)</option>
              </select>
            </div>
            <div class="rd-campo">
              <label>Horários (HH:mm separados por vírgula)</label>
              <input class="campo" id="rd-horarios" value="${esc((cfg.horarios || []).join(', '))}" placeholder="08:30, 16:30">
            </div>
            <div class="rd-campo">
              <label>Máximo de peças por dia</label>
              <input class="campo" id="rd-max-dia" type="number" min="1" max="6" value="${esc(cfg.maxPorDia)}">
            </div>
          </div>
          <div class="rd-campo">
            <label>Dias da semana</label>
            <div class="rd-acoes" style="margin-bottom:4px">
              <button type="button" class="botao fantasma" id="rd-dias-todos">Todos os dias (Dom–Sáb)</button>
              <button type="button" class="botao fantasma" id="rd-dias-uteis">Seg a Sex</button>
            </div>
            <div class="rd-dias" id="rd-dias">
              ${DIAS.map((d, i) => `<button type="button" class="rd-dia ${(cfg.diasSemana || []).includes(i) ? 'sel' : ''}" data-dia="${i}">${d}</button>`).join('')}
            </div>
          </div>
          <div class="rd-acoes">
            <button type="button" class="botao primaria" id="rd-btn-salvar">Salvar agenda e filtros</button>
            <button type="button" class="botao fantasma" id="rd-btn-rodar" ${estado.rodando ? 'disabled' : ''}>Rodar 1 ciclo agora</button>
          </div>
          <div class="rd-msg" id="rd-msg-cfg"></div>
        </div>

        <div class="rd-card">
          <div class="rd-cab">
            <h2>Filtro de engajamento e perfil</h2>
            <span class="rd-badge">Hoje: ${estado.criadosHoje}/${cfg.maxPorDia}</span>
          </div>
          <div class="rd-form-2">
            <div class="rd-campo">
              <label>Mínimo de views (corte de viralidade)</label>
              <input class="campo" id="rd-min-views" type="number" min="0" step="10000" value="${esc(cfg.minViews)}">
            </div>
            <div class="rd-campo">
              <label>Outlier mínimo (views ÷ inscritos, busca YT)</label>
              <input class="campo" id="rd-min-outlier" type="number" min="0" step="0.5" value="${esc(cfg.minOutlier)}">
            </div>
          </div>
          <div class="rd-campo">
            <label>Palavras-chave do seu perfil (vírgula — filtra relevância)</label>
            <input class="campo" id="rd-keywords" value="${esc(cfg.palavrasChavePerfil)}" placeholder="imóveis, alto padrão, lançamento, investimento, corretor">
          </div>
          <div class="rd-form-2">
            <div class="rd-campo">
              <label>Nicho</label>
              <input class="campo" id="rd-nicho" value="${esc(cfg.nicho)}">
            </div>
            <div class="rd-campo">
              <label>Público-alvo</label>
              <input class="campo" id="rd-publico" value="${esc(cfg.publico)}">
            </div>
          </div>
          <div class="rd-form-2">
            <div class="rd-campo">
              <label>Tom de voz</label>
              <input class="campo" id="rd-tom" value="${esc(cfg.tom)}">
            </div>
            <div class="rd-campo">
              <label>CTA final</label>
              <input class="campo" id="rd-chamada" value="${esc(cfg.chamada)}">
            </div>
          </div>
          <div class="rd-form-2" style="margin-top:8px">
            <div class="rd-campo">
              <label>Estilo padrão (Fábrica)</label>
              <select class="campo" id="rd-rec-estilo">
                <option value="">Automático</option>
                ${(estado.catalogoFabrica?.meusEstilos || []).map((x) => `<option value="${esc(x.id)}" ${cfg.receitaFabrica?.meuEstiloId === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}
              </select>
            </div>
            <div class="rd-campo">
              <label>Formato padrão (Fábrica)</label>
              <select class="campo" id="rd-rec-formato">
                <option value="">Automático</option>
                ${(estado.catalogoFabrica?.formatos || []).map((x) => `<option value="${esc(x.id)}" ${cfg.receitaFabrica?.formatoId === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="rd-campo">
            <label>Skill padrão (Fábrica)</label>
            <select class="campo" id="rd-rec-skill">
              <option value="">Automático</option>
              ${(estado.catalogoFabrica?.skills || []).map((x) => `<option value="${esc(x.id)}" ${cfg.receitaFabrica?.skillId === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      ${(estado.calendario || []).length ? `
        <div class="rd-card" style="margin-bottom:16px">
          <div class="rd-cab">
            <h2>Calendário semanal unificado (IG · YT Shorts · Drive)</h2>
            <span class="rd-badge">${estado.calendario.length} dias</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">
            ${estado.calendario.map((dia) => `
              <div style="padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.02);font-size:12px">
                <div style="font-weight:700;margin-bottom:6px">${esc(dia.rotulo || dia.data)}</div>
                <div>IG: ${dia.instagram.publicados} pub · ${dia.instagram.agendados} ag · ${dia.instagram.rascunhos} rasc</div>
                <div>YT: ${dia.youtube.prontos} env · ${dia.youtube.fila} fila</div>
                <div>Drive: ${dia.drive} backup(s)</div>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

      <div class="rd-card" style="margin-bottom:16px">
        <div class="rd-cab">
          <h2>Fontes de referência (${fontes.length})</h2>
          <div class="rd-acoes">
            <button type="button" class="botao fantasma" id="rd-btn-pautas-prontas">Carregar 5 pautas imobiliárias</button>
            <button type="button" class="botao fantasma" id="rd-btn-testar">Testar fontes agora</button>
          </div>
        </div>
        <div class="rd-nova-fonte">
          <select class="campo" id="rd-src-tipo">
            <option value="youtube-canal">Canal YouTube (@handle ou UC…)</option>
            <option value="youtube-busca">Busca Outliers YouTube</option>
            <option value="instagram-perfil">Perfil IG (Business Discovery)</option>
            <option value="link-publico">Link público (YT / Reel)</option>
            <option value="pauta">Pauta própria da marca</option>
          </select>
          <input class="campo" id="rd-src-valor" placeholder="@canal, termo de busca, URL pública ou tema da pauta">
          <input class="campo" id="rd-src-rotulo" placeholder="Nome curto (opcional)">
          <button type="button" class="botao primaria" id="rd-btn-add">Adicionar</button>
        </div>
        <div class="rd-lista">
          ${fontes.length ? fontes.map((f) => `
            <div class="rd-item">
              <div class="rd-item-info">
                <div class="rd-item-tit">${esc(f.rotulo)} <span class="rd-badge">${esc(TIPO_LBL[f.tipo] || f.tipo)}</span></div>
                <div class="rd-item-meta">${esc(f.valor)}</div>
              </div>
              <button type="button" class="botao fantasma" data-rm-fonte="${esc(f.id)}">Remover</button>
            </div>`).join('') : '<p class="dica">Nenhuma fonte cadastrada ainda. Adicione canais YouTube de referência, buscas ou pautas próprias.</p>'}
        </div>
        <div class="rd-msg" id="rd-msg-src"></div>
        <details style="margin-top:10px;font-size:12px;opacity:.92">
          <summary style="cursor:pointer">Meta Business Discovery (monitorar perfis IG oficiais) — ${estado.metaBusinessDiscovery?.conectado ? `Conectado (${esc(estado.metaBusinessDiscovery.igBusinessIdMascara)})` : 'Opcional'}</summary>
          <div class="rd-form-2" style="margin-top:8px">
            <input class="campo" id="rd-meta-igid" placeholder="IG Business Account ID (somente números)" autocomplete="off">
            <input class="campo" id="rd-meta-token" type="password" placeholder="Token Meta Graph API (criptografado)" autocomplete="off">
          </div>
          <div class="rd-acoes" style="margin-top:6px">
            <button type="button" class="botao fantasma" id="rd-btn-meta-save">Salvar credenciais Meta</button>
            ${estado.metaBusinessDiscovery?.conectado ? '<button type="button" class="botao fantasma" id="rd-btn-meta-del">Remover</button>' : ''}
          </div>
          <div class="rd-msg" id="rd-msg-meta"></div>
        </details>
        ${(estado.avisosTeste || []).length ? `<div class="dica">${estado.avisosTeste.map((a) => `• ${esc(a)}`).join('<br>')}</div>` : ''}
        ${estado.refsTeste ? `
          <div class="rd-lista">
            ${estado.refsTeste.length ? estado.refsTeste.map((r) => `
              <div class="rd-item">
                <div class="rd-item-info">
                  <div class="rd-item-tit">${esc(r.titulo)} <span class="rd-badge">${esc(r.plataforma)}</span></div>
                  <div class="rd-item-meta">
                    ${r.views !== null ? `${Number(r.views).toLocaleString('pt-BR')} views · ` : ''}
                    ${r.outlier ? `outlier ${Number(r.outlier).toFixed(1)}x · ` : ''}
                    score ${r.scoreEngajamento} ·
                    <span class="${r.elegivel ? 'rd-ref-ok' : 'rd-ref-nao'}">${r.elegivel ? 'Elegível (alto engajamento + perfil)' : 'Abaixo do corte'}</span>
                  </div>
                </div>
                ${r.link ? `<a class="botao fantasma" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Ver</a>` : ''}
              </div>`).join('') : '<p class="dica">Nenhuma referência retornada.</p>'}
          </div>` : ''}
      </div>

      <div class="rd-card">
        <div class="rd-cab">
          <h2>Histórico de execuções (${hist.length})</h2>
          <button type="button" class="botao fantasma" id="rd-btn-refresh">Atualizar</button>
        </div>
        <div class="rd-lista">
          ${hist.length ? hist.map((ex) => `
            <div class="rd-item">
              <div class="rd-item-info">
                <div class="rd-item-tit">
                  ${esc(ex.titulo || ex.motivo || ex.erro || 'Execução')}
                  <span class="rd-badge ${esc(ex.status)}">${esc(ex.status)}</span>
                  ${ex.formato ? `<span class="rd-badge">${esc(ex.formato)}</span>` : ''}
                </div>
                <div class="rd-item-meta">
                  ${esc(ex.criadoEm ? new Date(ex.criadoEm).toLocaleString('pt-BR') : '')} · origem: ${esc(ex.origem || 'manual')}
                  ${ex.refTitulo ? ` · ref: ${esc(ex.refTitulo)}${ex.refViews ? ` (${Number(ex.refViews).toLocaleString('pt-BR')} views)` : ''}` : ''}
                </div>
              </div>
              <button type="button" class="botao fantasma" data-rm-hist="${esc(ex.id)}">Limpar</button>
            </div>`).join('') : '<p class="dica">Nenhuma execução registrada ainda.</p>'}
        </div>
      </div>
    `;

    raiz.querySelectorAll('#rd-dias .rd-dia').forEach((b) => { b.onclick = () => b.classList.toggle('sel'); });
    const btnTodos = document.getElementById('rd-dias-todos');
    if (btnTodos) btnTodos.onclick = () => raiz.querySelectorAll('#rd-dias .rd-dia').forEach((b) => b.classList.add('sel'));
    const btnUteis = document.getElementById('rd-dias-uteis');
    if (btnUteis) btnUteis.onclick = () => raiz.querySelectorAll('#rd-dias .rd-dia').forEach((b) => b.classList.toggle('sel', [1, 2, 3, 4, 5].includes(Number(b.dataset.dia))));
    const btnPautas = document.getElementById('rd-btn-pautas-prontas');
    if (btnPautas) btnPautas.onclick = async () => {
      const modelos = [
        { rotulo: '3 erros na compra de alto padrão', valor: '3 erros silenciosos que fazem compradores perderem dinheiro em imóveis de alto padrão' },
        { rotulo: 'Aluguel vs Compra em 2027', valor: 'Comparativo direto entre investir em renda fixa ou comprar imóvel de alto padrão em 2027' },
        { rotulo: 'Checklist da primeira visita', valor: 'Checklist objetivo de 5 pontos para avaliar em uma visita de lançamento imobiliário' },
        { rotulo: 'Valorização por bairro', valor: 'O que realmente faz um bairro multiplicar o valor do metro quadrado nos próximos 3 anos' },
        { rotulo: 'Financiamento estratégico', valor: 'Como usar financiamento imobiliário de forma inteligente sem travar o fluxo de caixa' },
      ];
      const existentes = new Set((estado.config?.fontes || []).map((f) => f.rotulo));
      const novas = modelos
        .filter((m) => !existentes.has(m.rotulo))
        .map((m, i) => ({ id: `pauta-${Date.now().toString(36)}-${i}`, tipo: 'pauta', valor: m.valor, rotulo: m.rotulo, ativo: true }));
      if (!novas.length) { msg('rd-msg-src', 'As 5 pautas já estão cadastradas.', 'ok'); return; }
      try {
        const d = await req('/api/radar/config', { method: 'POST', body: JSON.stringify({ ...lerConfigForm(), fontes: [...(estado.config?.fontes || []), ...novas] }) });
        estado.config = d.config;
        render();
        msg('rd-msg-src', `${novas.length} pauta(s) adicionada(s). Revise e ative o cron quando quiser.`, 'ok');
      } catch (e) {
        msg('rd-msg-src', e.message, 'erro');
      }
    };
    const btnSalvar = document.getElementById('rd-btn-salvar'); if (btnSalvar) btnSalvar.onclick = salvarConfig;
    const btnRodar = document.getElementById('rd-btn-rodar'); if (btnRodar) btnRodar.onclick = executarAgora;
    const btnAdd = document.getElementById('rd-btn-add'); if (btnAdd) btnAdd.onclick = adicionarFonte;
    const btnTestar = document.getElementById('rd-btn-testar'); if (btnTestar) btnTestar.onclick = testarFontes;
    const btnRef = document.getElementById('rd-btn-refresh'); if (btnRef) btnRef.onclick = carregar;
    const btnMetaSave = document.getElementById('rd-btn-meta-save');
    if (btnMetaSave) btnMetaSave.onclick = async () => {
      try {
        const igBusinessId = String(document.getElementById('rd-meta-igid')?.value || '').trim();
        const metaToken = String(document.getElementById('rd-meta-token')?.value || '').trim();
        await req('/api/radar/meta-credenciais', { method: 'POST', body: JSON.stringify({ igBusinessId, metaToken }) });
        await carregar();
        msg('rd-msg-meta', 'Credenciais Meta Business Discovery salvas com criptografia.', 'ok');
      } catch (e) {
        msg('rd-msg-meta', e.message, 'erro');
      }
    };
    const btnMetaDel = document.getElementById('rd-btn-meta-del');
    if (btnMetaDel) btnMetaDel.onclick = async () => {
      try {
        await req('/api/radar/meta-credenciais', { method: 'DELETE' });
        await carregar();
        msg('rd-msg-meta', 'Credenciais Meta removidas.', 'ok');
      } catch (e) {
        msg('rd-msg-meta', e.message, 'erro');
      }
    };
    raiz.querySelectorAll('[data-rm-fonte]').forEach((b) => { b.onclick = () => removerFonte(b.dataset.rmFonte); });
    raiz.querySelectorAll('[data-rm-hist]').forEach((b) => { b.onclick = () => apagarHistorico(b.dataset.rmHist); });
  }

  return { abrir: () => carregar().catch((e) => console.error('[radar]', e)) };
})();
