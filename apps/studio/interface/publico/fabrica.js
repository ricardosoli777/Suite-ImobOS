// imobOS Studio — FÁBRICA DE CRIATIVOS (interface/fabrica.mjs)
const FC = (() => {
  let resumo = null;
  let aba = 'produzir';
  let subPrompts = 'prompts'; // 'prompts' | 'skills'
  let montada = false;
  let gerando = false;
  let produzindo = false;
  let skillAberta = null; // { id, conteudo }

  const selecao = {
    meuEstilo: null,   // { id, numero, nome, funil }
    formato: null,     // { id, numero, nome, funil }
    visual: null,      // { id, numero, nome, categoria }
    efeitos: [],       // [{ id, nome, familia }]
    prompt: null,      // { slug, category }
    skill: null,       // { id, nome }
  };

  const briefing = {
    tema: '',
    publico: '',
    funil: 'Topo',
    entrega: 'video',
    duracao: '30',
    zonaSegura: 'reels',
    chamada: '',
    observacoes: '',
  };

  const resultado = {
    titulo: '',
    ganchosAb: '',
    roteiro: '',
    planoEfeitos: '',
    legendaInstagram: '',
    copyMetaAds: '',
    msg: '',
    msgTipo: '',
  };

  const filtros = {
    meusQ: '', meusLinha: '',
    fmtQ: '', fmtFunil: '',
    visQ: '', visCat: '',
    efQ: '', efFam: '',
    prQ: '', prCat: '',
    skQ: '',
  };

  const $raiz = () => document.querySelector('#fc-raiz');
  const txt = (v) => esc(v == null ? '' : String(v));

  async function apiJson(url, opts) {
    const r = await fetch(url, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  }

  async function carregarResumo() {
    try {
      resumo = await apiJson('/api/fabrica/resumo');
      const badge = document.querySelector('#contador-fabrica');
      if (badge) {
        const tot = (resumo.contagens?.meusEstilos || 0) + (resumo.contagens?.formatos || 0);
        badge.textContent = tot ? String(tot) : '';
      }
    } catch {
      resumo = { ativo: false, contagens: {}, linhas: [], funis: [], categoriasVisuais: [], familiasEfeitos: [], categoriasPrompts: [] };
    }
    return resumo;
  }

  function selecaoPayload() {
    return {
      meuEstiloId: selecao.meuEstilo?.id || null,
      meuEstiloNome: selecao.meuEstilo?.nome || null,
      formatoId: selecao.formato?.id || null,
      formatoNome: selecao.formato?.nome || null,
      visualId: selecao.visual?.id || null,
      visualNome: selecao.visual?.nome || null,
      efeitosIds: selecao.efeitos.map((e) => e.id),
      promptSlug: selecao.prompt?.slug || null,
      skillId: selecao.skill?.id || null,
    };
  }

  function htmlShell() {
    const c = resumo?.contagens || {};
    const stats = resumo?.ativo ? `
      <div class="fc-stats">
        <span class="fc-stat"><b>${c.meusEstilos || 0}</b> meus modelos</span>
        <span class="fc-stat"><b>${c.formatos || 0}</b> formatos</span>
        <span class="fc-stat"><b>${c.visuais || 0}</b> visuais (V1–V50)</span>
        <span class="fc-stat"><b>${c.efeitos || 0}</b> efeitos</span>
        <span class="fc-stat"><b>${c.prompts || 0}</b> prompts MIT</span>
        <span class="fc-stat"><b>${c.skills || 0}</b> skills</span>
        <span class="fc-stat"><b>${c.conhecimento || 0}</b> bases</span>
      </div>` : `<div class="aviso" style="margin-bottom:14px">O catálogo privado da Fábrica de Criativos não está montado neste servidor (<code>STUDIO_FABRICA_DIR</code>).</div>`;

    const abas = [
      ['produzir', 'Produzir', ''],
      ['meus', 'Meus Modelos', c.meusEstilos || 0],
      ['formatos', 'Formatos', c.formatos || 0],
      ['visuais', 'Visuais', c.visuais || 0],
      ['efeitos', 'Efeitos', c.efeitos || 0],
      ['prompts', 'Prompts & Skills', (c.prompts || 0) + (c.skills || 0)],
    ];

    return `
      <div class="fc-cab">
        <div>
          <h1>Fábrica de <em>Criativos</em></h1>
          <p class="sub">Seus modelos, formatos, direções visuais, efeitos, prompts e skills privados — prontos para gerar roteiro, variações A/B, legenda e enfileirar a produção.</p>
        </div>
      </div>
      ${stats}
      <div class="fc-tabs">
        ${abas.map(([id, nome, qtd]) => `<button type="button" class="fc-tab ${aba === id ? 'ativo' : ''}" data-fc-aba="${id}">${nome}${qtd ? ` <small>${qtd}</small>` : ''}</button>`).join('')}
      </div>
      <div id="fc-conteudo"></div>`;
  }

  function htmlPillsReceita() {
    const pills = [];
    if (selecao.meuEstilo) pills.push(`<span class="fc-pill">Modelo #${txt(selecao.meuEstilo.numero)}: <b>${txt(selecao.meuEstilo.nome)}</b><button type="button" data-fc-clear="meuEstilo" title="Remover">×</button></span>`);
    if (selecao.formato) pills.push(`<span class="fc-pill">Formato #${txt(selecao.formato.numero)}: <b>${txt(selecao.formato.nome)}</b><button type="button" data-fc-clear="formato" title="Remover">×</button></span>`);
    if (selecao.visual) pills.push(`<span class="fc-pill">Visual ${txt(selecao.visual.numero)}: <b>${txt(selecao.visual.nome)}</b><button type="button" data-fc-clear="visual" title="Remover">×</button></span>`);
    for (const e of selecao.efeitos) {
      pills.push(`<span class="fc-pill">Efeito: <b>${txt(e.nome)}</b><button type="button" data-fc-clear-ef="${txt(e.id)}" title="Remover">×</button></span>`);
    }
    if (selecao.prompt) pills.push(`<span class="fc-pill">Prompt: <b>${txt(selecao.prompt.slug)}</b><button type="button" data-fc-clear="prompt" title="Remover">×</button></span>`);
    if (selecao.skill) pills.push(`<span class="fc-pill">Skill: <b>${txt(selecao.skill.id)}</b><button type="button" data-fc-clear="skill" title="Remover">×</button></span>`);
    return pills.length
      ? pills.join('')
      : '<span class="dica" style="margin:0">Nenhum item selecionado ainda (opcional). Escolha um modelo, visual ou efeitos nas abas ao lado.</span>';
  }

  function desenharProduzir(box) {
    const legLen = (resultado.legendaInstagram || '').length;
    const temConfirmar = /\[CONFIRMAR\]/i.test(`${resultado.roteiro}\n${resultado.legendaInstagram}\n${resultado.copyMetaAds}`);
    const legAlerta = legLen > 2200 || temConfirmar;

    box.innerHTML = `
      <div class="fc-grid">
        <div class="bloco">
          <h2><span class="num">1</span> Briefing &amp; Oferta</h2>
          <div class="fc-campo-bloco">
            <label for="fc-tema">Tema / Oferta / Empreendimento *</label>
            <textarea class="campo" id="fc-tema" placeholder="Ex.: Lançamento de apartamentos 2 quartos com varanda gourmet perto do metrô, focado em sair do aluguel">${txt(briefing.tema)}</textarea>
          </div>
          <div class="fc-form-linha">
            <div class="fc-campo-bloco">
              <label for="fc-publico">Público-alvo</label>
              <input class="campo" id="fc-publico" placeholder="Ex.: Casais 28–42 anos" value="${txt(briefing.publico)}">
            </div>
            <div class="fc-campo-bloco">
              <label for="fc-funil">Estágio do funil</label>
              <select class="campo" id="fc-funil">
                ${['Topo', 'Meio', 'Fundo', 'Remarketing'].map((f) => `<option value="${f}" ${briefing.funil === f ? 'selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="fc-form-linha">
            <div class="fc-campo-bloco">
              <label for="fc-entrega">Entrega</label>
              <select class="campo" id="fc-entrega">
                <option value="video" ${briefing.entrega === 'video' ? 'selected' : ''}>Vídeo 9:16 único</option>
                <option value="lote-ab" ${briefing.entrega === 'lote-ab' ? 'selected' : ''}>Lote A/B (3 ganchos: G1, G2, G3)</option>
                <option value="carrossel" ${briefing.entrega === 'carrossel' ? 'selected' : ''}>Carrossel Instagram</option>
              </select>
            </div>
            <div class="fc-campo-bloco">
              <label for="fc-duracao">Duração alvo</label>
              <select class="campo" id="fc-duracao">
                ${['20', '30', '45', '60'].map((d) => `<option value="${d}" ${briefing.duracao === d ? 'selected' : ''}>${d} segundos</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="fc-form-linha">
            <div class="fc-campo-bloco">
              <label for="fc-zona">Zona segura</label>
              <select class="campo" id="fc-zona">
                <option value="reels" ${briefing.zonaSegura === 'reels' ? 'selected' : ''}>Reels (y 420–1250)</option>
                <option value="feed45" ${briefing.zonaSegura === 'feed45' ? 'selected' : ''}>Feed 4:5 (y 285–1635)</option>
              </select>
            </div>
            <div class="fc-campo-bloco">
              <label for="fc-chamada">CTA desejada</label>
              <input class="campo" id="fc-chamada" placeholder="Ex.: Comente VISITA ou toque em Saiba mais" value="${txt(briefing.chamada)}">
            </div>
          </div>
          <div class="fc-campo-bloco">
            <label for="fc-obs">Observações / Restrições</label>
            <input class="campo" id="fc-obs" placeholder="Ex.: Sem mostrar preço, foco em localização e lazer" value="${txt(briefing.observacoes)}">
          </div>

          <h2 style="margin-top:16px"><span class="num">2</span> Receita selecionada</h2>
          <div class="fc-sel-bar" id="fc-sel-bar">${htmlPillsReceita()}</div>
          <div class="fc-atalhos">
            <button type="button" class="botao fantasma" data-fc-ir="meus">+ Modelo</button>
            <button type="button" class="botao fantasma" data-fc-ir="formatos">+ Formato</button>
            <button type="button" class="botao fantasma" data-fc-ir="visuais">+ Visual V1–V50</button>
            <button type="button" class="botao fantasma" data-fc-ir="efeitos">+ Efeito (${selecao.efeitos.length}/5)</button>
            <button type="button" class="botao fantasma" data-fc-ir="prompts">+ Prompt / Skill</button>
          </div>
          <div class="fc-acoes">
            <button type="button" class="botao" id="fc-gerar" ${gerando ? 'disabled' : ''}>${gerando ? '<span class="girando"></span> Gerando com sua IA…' : '✨ Gerar roteiro, ganchos e copy'}</button>
          </div>
          <div class="fc-msg ${resultado.msgTipo}" id="fc-msg">${txt(resultado.msg)}</div>
        </div>

        <div class="bloco fc-result">
          <h2><span class="num">3</span> Roteiro, som &amp; copy</h2>
          <div class="fc-campo-bloco">
            <label for="fc-res-titulo">Título do projeto</label>
            <input class="campo" id="fc-res-titulo" placeholder="Gerado automaticamente ou digite aqui" value="${txt(resultado.titulo)}">
          </div>
          ${briefing.entrega === 'lote-ab' || resultado.ganchosAb ? `
          <div class="fc-campo-bloco">
            <label for="fc-res-ganchos">Ganchos A/B (G1, G2, G3)</label>
            <textarea class="campo" id="fc-res-ganchos" placeholder="G1: …&#10;G2: …&#10;G3: …">${txt(resultado.ganchosAb)}</textarea>
          </div>` : ''}
          <div class="fc-campo-bloco">
            <label for="fc-res-roteiro">Roteiro / Slides</label>
            <textarea class="campo fc-rot" id="fc-res-roteiro" placeholder="O roteiro gerado aparecerá aqui para revisão antes de produzir.">${txt(resultado.roteiro)}</textarea>
          </div>
          <div class="fc-campo-bloco">
            <label for="fc-res-plano">Plano de efeitos &amp; som</label>
            <textarea class="campo" id="fc-res-plano" placeholder="Trilha, efeitos visuais e SFX sugeridos da biblioteca /app/sons">${txt(resultado.planoEfeitos)}</textarea>
          </div>
          <div class="fc-campo-bloco">
            <label for="fc-res-legenda">Legenda orgânica (Instagram)</label>
            <textarea class="campo" id="fc-res-legenda" placeholder="Legenda pronta para postar no Instagram (até 2.200 caracteres)">${txt(resultado.legendaInstagram)}</textarea>
            <div class="fc-meta-leg ${legAlerta ? 'alerta' : ''}" id="fc-leg-meta">
              <span>${legLen} / 2200 caracteres</span>
              <span>${temConfirmar ? '⚠ Contém [CONFIRMAR] — revise antes de postar' : (legLen > 2200 ? '⚠ Acima do limite do Instagram' : '')}</span>
            </div>
          </div>
          <div class="fc-campo-bloco">
            <label for="fc-res-ads">Copy Meta Ads (separada da legenda orgânica)</label>
            <textarea class="campo" id="fc-res-ads" placeholder="Headline | Texto principal | Descrição | Botão">${txt(resultado.copyMetaAds)}</textarea>
          </div>

          <h2 style="margin-top:16px"><span class="num">4</span> Produzir na fila</h2>
          <div class="fc-acoes">
            <button type="button" class="botao" id="fc-produzir" ${produzindo ? 'disabled' : ''}>${produzindo ? '<span class="girando"></span> Enfileirando…' : (briefing.entrega === 'lote-ab' ? '🎬 Enfileirar lote A/B (3 vídeos)' : '🎬 Enviar para fila de produção')}</button>
            <button type="button" class="botao fantasma" id="fc-produzir-carrossel" ${produzindo ? 'disabled' : ''}>🖼️ Enviar como Carrossel</button>
            <button type="button" class="botao fantasma" onclick="irPara('lista')">Ver Meus vídeos</button>
          </div>
        </div>
      </div>`;

    const bind = (sel, obj, key, aoMudar) => {
      const el = box.querySelector(sel);
      if (!el) return;
      el.addEventListener('input', () => { obj[key] = el.value; if (aoMudar) aoMudar(el.value); });
      el.addEventListener('change', () => { obj[key] = el.value; if (aoMudar) aoMudar(el.value); });
    };
    bind('#fc-tema', briefing, 'tema');
    bind('#fc-publico', briefing, 'publico');
    bind('#fc-funil', briefing, 'funil');
    bind('#fc-entrega', briefing, 'entrega', () => desenharProduzir(box));
    bind('#fc-duracao', briefing, 'duracao');
    bind('#fc-zona', briefing, 'zonaSegura');
    bind('#fc-chamada', briefing, 'chamada');
    bind('#fc-obs', briefing, 'observacoes');
    bind('#fc-res-titulo', resultado, 'titulo');
    bind('#fc-res-ganchos', resultado, 'ganchosAb');
    bind('#fc-res-roteiro', resultado, 'roteiro');
    bind('#fc-res-plano', resultado, 'planoEfeitos');
    bind('#fc-res-ads', resultado, 'copyMetaAds');
    bind('#fc-res-legenda', resultado, 'legendaInstagram', () => {
      const meta = box.querySelector('#fc-leg-meta');
      if (!meta) return;
      const n = resultado.legendaInstagram.length;
      const conf = /\[CONFIRMAR\]/i.test(`${resultado.roteiro}\n${resultado.legendaInstagram}\n${resultado.copyMetaAds}`);
      meta.className = 'fc-meta-leg' + (n > 2200 || conf ? ' alerta' : '');
      meta.innerHTML = `<span>${n} / 2200 caracteres</span><span>${conf ? '⚠ Contém [CONFIRMAR] — revise antes de postar' : (n > 2200 ? '⚠ Acima do limite do Instagram' : '')}</span>`;
    });

    box.querySelector('#fc-gerar')?.addEventListener('click', async () => {
      if (!briefing.tema.trim()) {
        resultado.msg = 'Escreva o tema, oferta ou empreendimento no passo 1.';
        resultado.msgTipo = 'erro';
        desenharProduzir(box);
        return;
      }
      gerando = true;
      resultado.msg = 'Consultando sua IA com a receita e regras da Fábrica…';
      resultado.msgTipo = '';
      desenharProduzir(box);
      try {
        const d = await apiJson('/api/fabrica/gerar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ briefing, selecao: selecaoPayload() }),
        });
        const s = d.secoes || {};
        resultado.titulo = s.titulo || briefing.tema.slice(0, 60);
        resultado.ganchosAb = s.ganchosAb || '';
        resultado.roteiro = s.roteiro || d.texto || '';
        resultado.planoEfeitos = s.planoEfeitos || '';
        resultado.legendaInstagram = s.legendaInstagram || '';
        resultado.copyMetaAds = s.copyMetaAds || '';
        resultado.msg = 'Roteiro, plano de som e copy prontos! Revise e clique em Enviar para fila.';
        resultado.msgTipo = 'ok';
      } catch (e) {
        resultado.msg = e.message;
        resultado.msgTipo = 'erro';
      } finally {
        gerando = false;
        if (aba === 'produzir') desenharProduzir(box);
      }
    });

    const enviarFila = async (forcarCarrossel) => {
      if (!resultado.roteiro.trim()) {
        resultado.msg = 'Gere ou escreva o roteiro antes de enviar para a fila.';
        resultado.msgTipo = 'erro';
        desenharProduzir(box);
        return;
      }
      produzindo = true;
      resultado.msg = 'Criando projeto(s) e enfileirando na VPS…';
      resultado.msgTipo = '';
      desenharProduzir(box);
      try {
        const entregaEf = forcarCarrossel ? 'carrossel' : briefing.entrega;
        const d = await apiJson('/api/fabrica/produzir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: resultado.titulo || briefing.tema.slice(0, 60),
            entrega: entregaEf,
            ganchosAb: resultado.ganchosAb,
            roteiro: resultado.roteiro,
            planoEfeitos: resultado.planoEfeitos,
            legendaInstagram: resultado.legendaInstagram,
            copyMetaAds: resultado.copyMetaAds,
            briefing,
            selecao: selecaoPayload(),
            iniciar: true,
          }),
        });
        const qtd = (d.criados || []).length;
        resultado.msg = `${qtd} projeto(s) criado(s) e enviado(s) para a fila! Abra "Meus vídeos" para acompanhar.`;
        resultado.msgTipo = 'ok';
        if (typeof carregarLista === 'function') carregarLista();
      } catch (e) {
        resultado.msg = e.message;
        resultado.msgTipo = 'erro';
      } finally {
        produzindo = false;
        if (aba === 'produzir') desenharProduzir(box);
      }
    };
    box.querySelector('#fc-produzir')?.addEventListener('click', () => enviarFila(false));
    box.querySelector('#fc-produzir-carrossel')?.addEventListener('click', () => enviarFila(true));
  }

  async function desenharMeus(box) {
    const linhas = resumo?.linhas || [];
    box.innerHTML = `
      <div class="fc-barra">
        <input class="campo" id="fc-meus-q" placeholder="Buscar por nome, número ou nicho (ex.: corretor, imóvel, tour)" value="${txt(filtros.meusQ)}">
      </div>
      <div class="fc-chips" id="fc-meus-linhas">
        <button type="button" class="fc-chip ${filtros.meusLinha === '' ? 'sel' : ''}" data-linha="">Todas as linhas</button>
        ${linhas.map((l) => `<button type="button" class="fc-chip ${filtros.meusLinha === l ? 'sel' : ''}" data-linha="${txt(l)}">${txt(l)}</button>`).join('')}
      </div>
      <div id="fc-meus-grade"><p class="dica"><span class="girando"></span> Carregando modelos…</p></div>`;

    const grade = box.querySelector('#fc-meus-grade');
    const carregar = async () => {
      const qs = new URLSearchParams();
      if (filtros.meusQ.trim()) qs.set('q', filtros.meusQ.trim());
      if (filtros.meusLinha) qs.set('linha', filtros.meusLinha);
      const itens = await apiJson(`/api/fabrica/meus-estilos?${qs.toString()}`);
      grade.innerHTML = itens.length ? `<div class="fc-cards">${itens.map((x) => `
        <div class="fc-card ${selecao.meuEstilo?.id === x.id ? 'sel' : ''}">
          <div class="fc-thumb">
            ${x.capaUrl ? `<img src="${txt(x.capaUrl)}" loading="lazy" alt="${txt(x.nome)}">` : `<div class="fc-thumb-vazio">#${txt(x.numero)}</div>`}
            <span class="fc-num">#${txt(x.numero)}</span>
            ${x.funil ? `<span class="fc-tag-funil">${txt(x.funil)}</span>` : ''}
          </div>
          <div class="fc-card-corpo">
            <h3>${txt(x.nome)}</h3>
            <div class="fc-card-linha">${txt(x.linha)}</div>
            <div class="fc-card-desc">${txt(x.quando_usar || x.o_que_e)}</div>
            <div class="fc-card-rodape">
              <button type="button" class="botao" data-fc-usar-meu="${txt(x.id)}">${selecao.meuEstilo?.id === x.id ? '✓ Selecionado' : 'Usar modelo'}</button>
            </div>
          </div>
        </div>`).join('')}</div>` : '<p class="dica">Nenhum modelo encontrado para esse filtro.</p>';
      grade._itens = itens;
    };
    await carregar();
    box.querySelector('#fc-meus-q').addEventListener('input', (e) => { filtros.meusQ = e.target.value; carregar().catch(() => {}); });
    box.querySelector('#fc-meus-linhas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-linha]'); if (!b) return;
      filtros.meusLinha = b.dataset.linha;
      desenharMeus(box);
    });
    grade.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fc-usar-meu]'); if (!b) return;
      const x = (grade._itens || []).find((it) => it.id === b.dataset.fcUsarMeu);
      if (!x) return;
      selecao.meuEstilo = { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil };
      selecao.formato = null;
      aba = 'produzir';
      desenhar();
    });
  }

  async function desenharFormatos(box) {
    box.innerHTML = `
      <div class="fc-barra">
        <input class="campo" id="fc-fmt-q" placeholder="Buscar formato por nome, número ou uso" value="${txt(filtros.fmtQ)}">
        <select class="campo" id="fc-fmt-funil" style="max-width:220px">
          <option value="">Qualquer funil</option>
          ${['Topo', 'Meio', 'Fundo', 'Remarketing'].map((f) => `<option value="${f}" ${filtros.fmtFunil === f ? 'selected' : ''}>${f}</option>`).join('')}
        </select>
      </div>
      <div id="fc-fmt-grade"><p class="dica"><span class="girando"></span> Carregando formatos…</p></div>`;
    const grade = box.querySelector('#fc-fmt-grade');
    const carregar = async () => {
      const qs = new URLSearchParams();
      if (filtros.fmtQ.trim()) qs.set('q', filtros.fmtQ.trim());
      if (filtros.fmtFunil) qs.set('funil', filtros.fmtFunil);
      const itens = await apiJson(`/api/fabrica/formatos?${qs.toString()}`);
      grade.innerHTML = itens.length ? `<div class="fc-cards">${itens.map((x) => `
        <div class="fc-card ${selecao.formato?.id === x.id ? 'sel' : ''}">
          <div class="fc-thumb">
            ${x.capaUrl ? `<img src="${txt(x.capaUrl)}" loading="lazy" alt="${txt(x.nome)}">` : `<div class="fc-thumb-vazio">#${txt(x.numero)}</div>`}
            <span class="fc-num">#${txt(x.numero)}</span>
            ${x.funil ? `<span class="fc-tag-funil">${txt(x.funil)}</span>` : ''}
          </div>
          <div class="fc-card-corpo">
            <h3>${txt(x.nome)}</h3>
            <div class="fc-card-desc">${txt(x.quando_usar)}</div>
            <div class="fc-card-rodape">
              <button type="button" class="botao" data-fc-usar-fmt="${txt(x.id)}">${selecao.formato?.id === x.id ? '✓ Selecionado' : 'Usar formato'}</button>
            </div>
          </div>
        </div>`).join('')}</div>` : '<p class="dica">Nenhum formato encontrado.</p>';
      grade._itens = itens;
    };
    await carregar();
    box.querySelector('#fc-fmt-q').addEventListener('input', (e) => { filtros.fmtQ = e.target.value; carregar().catch(() => {}); });
    box.querySelector('#fc-fmt-funil').addEventListener('change', (e) => { filtros.fmtFunil = e.target.value; carregar().catch(() => {}); });
    grade.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fc-usar-fmt]'); if (!b) return;
      const x = (grade._itens || []).find((it) => it.id === b.dataset.fcUsarFmt);
      if (!x) return;
      selecao.formato = { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil };
      selecao.meuEstilo = null;
      aba = 'produzir';
      desenhar();
    });
  }

  async function desenharVisuais(box) {
    const cats = resumo?.categoriasVisuais || [];
    box.innerHTML = `
      <div class="fc-barra">
        <input class="campo" id="fc-vis-q" placeholder="Buscar visual V1–V50 (ex.: noir, minimalismo, suíço, editorial)" value="${txt(filtros.visQ)}">
      </div>
      <div class="fc-chips" id="fc-vis-cats">
        <button type="button" class="fc-chip ${filtros.visCat === '' ? 'sel' : ''}" data-cat="">Todas</button>
        ${cats.map((c) => `<button type="button" class="fc-chip ${filtros.visCat === c ? 'sel' : ''}" data-cat="${txt(c)}">${txt(c)}</button>`).join('')}
      </div>
      <div id="fc-vis-grade"><p class="dica"><span class="girando"></span> Carregando visuais…</p></div>`;
    const grade = box.querySelector('#fc-vis-grade');
    const carregar = async () => {
      const qs = new URLSearchParams();
      if (filtros.visQ.trim()) qs.set('q', filtros.visQ.trim());
      if (filtros.visCat) qs.set('categoria', filtros.visCat);
      const itens = await apiJson(`/api/fabrica/visuais?${qs.toString()}`);
      grade.innerHTML = itens.length ? `<div class="fc-cards">${itens.map((x) => `
        <div class="fc-card ${selecao.visual?.id === x.id ? 'sel' : ''}">
          <div class="fc-thumb">
            ${x.capaUrl ? `<img src="${txt(x.capaUrl)}" loading="lazy" alt="${txt(x.nome)}">` : `<div class="fc-thumb-vazio">${txt(x.numero)}</div>`}
            <span class="fc-num">${txt(x.numero)}</span>
            <span class="fc-tag-funil">${txt(x.categoria)}</span>
          </div>
          <div class="fc-card-corpo">
            <h3>${txt(x.nome)}</h3>
            <div class="fc-card-desc">${txt(x.quando_usar || x.o_que_e)}</div>
            <div class="fc-card-rodape">
              <button type="button" class="botao" data-fc-usar-vis="${txt(x.id)}">${selecao.visual?.id === x.id ? '✓ Selecionado' : 'Combinar visual'}</button>
            </div>
          </div>
        </div>`).join('')}</div>` : '<p class="dica">Nenhum visual encontrado.</p>';
      grade._itens = itens;
    };
    await carregar();
    box.querySelector('#fc-vis-q').addEventListener('input', (e) => { filtros.visQ = e.target.value; carregar().catch(() => {}); });
    box.querySelector('#fc-vis-cats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      filtros.visCat = b.dataset.cat;
      desenharVisuais(box);
    });
    grade.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fc-usar-vis]'); if (!b) return;
      const x = (grade._itens || []).find((it) => it.id === b.dataset.fcUsarVis);
      if (!x) return;
      selecao.visual = { id: x.id, numero: x.numero, nome: x.nome, categoria: x.categoria };
      aba = 'produzir';
      desenhar();
    });
  }

  async function desenharEfeitos(box) {
    const fams = resumo?.familiasEfeitos || [];
    box.innerHTML = `
      <div class="fc-barra">
        <input class="campo" id="fc-ef-q" placeholder="Buscar efeito por função ou fala (ex.: comparar, gráfico, antes e depois, cta)" value="${txt(filtros.efQ)}">
        <span class="dica" style="margin:0">${selecao.efeitos.length}/5 incluídos</span>
      </div>
      <div class="fc-chips" id="fc-ef-fams">
        <button type="button" class="fc-chip ${filtros.efFam === '' ? 'sel' : ''}" data-fam="">Todas as famílias</button>
        ${fams.map((f) => `<button type="button" class="fc-chip ${filtros.efFam === f ? 'sel' : ''}" data-fam="${txt(f)}">${txt(f)}</button>`).join('')}
      </div>
      <div id="fc-ef-lista"><p class="dica"><span class="girando"></span> Carregando efeitos…</p></div>`;
    const lista = box.querySelector('#fc-ef-lista');
    const carregar = async () => {
      const qs = new URLSearchParams({ limite: '60' });
      if (filtros.efQ.trim()) qs.set('q', filtros.efQ.trim());
      if (filtros.efFam) qs.set('familia', filtros.efFam);
      const d = await apiJson(`/api/fabrica/efeitos?${qs.toString()}`);
      const itens = d.itens || [];
      lista.innerHTML = `<div class="dica" style="margin:0 0 8px">Mostrando ${itens.length} de ${d.total || 0} efeitos.</div>`
        + (itens.length ? `<div class="fc-lista">${itens.map((x) => {
          const ativo = selecao.efeitos.some((e) => e.id === x.id);
          return `<div class="fc-row ${ativo ? 'sel' : ''}">
            <div>
              <div class="fc-row-titulo"><b>${txt(x.nome)}</b><span class="fc-badge">${txt(x.familia)}</span><code>${txt(x.id)}</code></div>
              <div class="fc-row-desc">${txt(x.relacao)}</div>
              ${x.gatilhos?.length ? `<div class="fc-row-desc" style="color:var(--texto-3)">Gatilhos: ${txt(x.gatilhos.slice(0, 3).join(' · '))}</div>` : ''}
            </div>
            <div class="fc-row-acoes">
              <button type="button" class="botao ${ativo ? '' : 'fantasma'}" data-fc-ef="${txt(x.id)}">${ativo ? '✓ Incluído' : '+ Incluir'}</button>
            </div>
          </div>`;
        }).join('')}</div>` : '<p class="dica">Nenhum efeito encontrado.</p>');
      lista._itens = itens;
    };
    await carregar();
    box.querySelector('#fc-ef-q').addEventListener('input', (e) => { filtros.efQ = e.target.value; carregar().catch(() => {}); });
    box.querySelector('#fc-ef-fams').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fam]'); if (!b) return;
      filtros.efFam = b.dataset.fam;
      desenharEfeitos(box);
    });
    lista.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fc-ef]'); if (!b) return;
      const id = b.dataset.fcEf;
      const idx = selecao.efeitos.findIndex((it) => it.id === id);
      if (idx >= 0) selecao.efeitos.splice(idx, 1);
      else if (selecao.efeitos.length < 5) {
        const x = (lista._itens || []).find((it) => it.id === id);
        if (x) selecao.efeitos.push({ id: x.id, nome: x.nome, familia: x.familia });
      } else {
        if (typeof avisar === 'function') avisar('Selecione no máximo 5 efeitos por criativo.');
        return;
      }
      desenharEfeitos(box);
    });
  }

  async function desenharPromptsESkills(box) {
    const c = resumo?.contagens || {};
    box.innerHTML = `
      <div class="fc-chips">
        <button type="button" class="fc-chip ${subPrompts === 'prompts' ? 'sel' : ''}" data-fc-sub="prompts">Prompts de animação (${c.prompts || 0})</button>
        <button type="button" class="fc-chip ${subPrompts === 'skills' ? 'sel' : ''}" data-fc-sub="skills">Skills da Fábrica (${c.skills || 0})</button>
      </div>
      <div id="fc-ps-body"></div>`;
    box.querySelectorAll('[data-fc-sub]').forEach((b) => {
      b.onclick = () => { subPrompts = b.dataset.fcSub; desenharPromptsESkills(box); };
    });
    const body = box.querySelector('#fc-ps-body');
    if (subPrompts === 'prompts') {
      const cats = resumo?.categoriasPrompts || [];
      body.innerHTML = `
        <div class="fc-barra">
          <input class="campo" id="fc-pr-q" placeholder="Buscar prompt (ex.: canvas, 3d, logo, reel, chart)" value="${txt(filtros.prQ)}">
          <select class="campo" id="fc-pr-cat" style="max-width:200px">
            <option value="">Todas categorias</option>
            ${cats.map((k) => `<option value="${txt(k)}" ${filtros.prCat === k ? 'selected' : ''}>${txt(k)}</option>`).join('')}
          </select>
        </div>
        <div id="fc-pr-lista"><p class="dica"><span class="girando"></span> Carregando prompts…</p></div>`;
      const lista = body.querySelector('#fc-pr-lista');
      const carregar = async () => {
        const qs = new URLSearchParams({ limite: '40' });
        if (filtros.prQ.trim()) qs.set('q', filtros.prQ.trim());
        if (filtros.prCat) qs.set('categoria', filtros.prCat);
        const d = await apiJson(`/api/fabrica/prompts?${qs.toString()}`);
        const itens = d.itens || [];
        lista.innerHTML = `<div class="dica" style="margin:0 0 8px">Mostrando ${itens.length} de ${d.total || 0} prompts MIT.</div>`
          + (itens.length ? `<div class="fc-lista">${itens.map((x) => `
            <div class="fc-row ${selecao.prompt?.slug === x.slug ? 'sel' : ''}">
              <div>
                <div class="fc-row-titulo"><b>${txt(x.slug)}</b><span class="fc-badge">${txt(x.category)}</span>${(x.tech_tags || []).slice(0, 3).map((t) => `<span class="fc-badge">${txt(t)}</span>`).join('')}</div>
                <div class="fc-row-prompt">${txt(x.prompt.slice(0, 360))}</div>
              </div>
              <div class="fc-row-acoes">
                <button type="button" class="botao" data-fc-pr="${txt(x.slug)}">${selecao.prompt?.slug === x.slug ? '✓ Selecionado' : 'Usar no briefing'}</button>
              </div>
            </div>`).join('')}</div>` : '<p class="dica">Nenhum prompt encontrado.</p>');
        lista._itens = itens;
      };
      await carregar();
      body.querySelector('#fc-pr-q').addEventListener('input', (e) => { filtros.prQ = e.target.value; carregar().catch(() => {}); });
      body.querySelector('#fc-pr-cat').addEventListener('change', (e) => { filtros.prCat = e.target.value; carregar().catch(() => {}); });
      lista.addEventListener('click', (e) => {
        const b = e.target.closest('[data-fc-pr]'); if (!b) return;
        const x = (lista._itens || []).find((it) => it.slug === b.dataset.fcPr);
        if (!x) return;
        selecao.prompt = { slug: x.slug, category: x.category };
        aba = 'produzir';
        desenhar();
      });
    } else {
      body.innerHTML = `
        <div class="fc-barra">
          <input class="campo" id="fc-sk-q" placeholder="Buscar skill (ex.: gancho, vsl, copy, remarketing, eva)" value="${txt(filtros.skQ)}">
        </div>
        ${skillAberta ? `<div class="bloco" style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <b>Skill: ${txt(skillAberta.id)}</b>
            <div style="display:flex;gap:6px">
              <button type="button" class="botao" id="fc-sk-usar-aberta">Usar no briefing</button>
              <button type="button" class="botao fantasma" id="fc-sk-fechar">Fechar</button>
            </div>
          </div>
          <pre class="fc-skill-pre">${txt(skillAberta.conteudo)}</pre>
        </div>` : ''}
        <div id="fc-sk-lista"><p class="dica"><span class="girando"></span> Carregando skills…</p></div>`;
      body.querySelector('#fc-sk-fechar')?.addEventListener('click', () => { skillAberta = null; desenharPromptsESkills(box); });
      body.querySelector('#fc-sk-usar-aberta')?.addEventListener('click', () => {
        if (!skillAberta) return;
        selecao.skill = { id: skillAberta.id, nome: skillAberta.id };
        aba = 'produzir';
        desenhar();
      });
      const lista = body.querySelector('#fc-sk-lista');
      const carregar = async () => {
        const qs = new URLSearchParams();
        if (filtros.skQ.trim()) qs.set('q', filtros.skQ.trim());
        const itens = await apiJson(`/api/fabrica/skills?${qs.toString()}`);
        lista.innerHTML = itens.length ? `<div class="fc-lista">${itens.map((x) => `
          <div class="fc-row ${selecao.skill?.id === x.id ? 'sel' : ''}">
            <div>
              <div class="fc-row-titulo"><b>${txt(x.id)}</b></div>
              <div class="fc-row-desc">${txt(x.descricao)}</div>
            </div>
            <div class="fc-row-acoes">
              <button type="button" class="botao fantasma" data-fc-sk-ver="${txt(x.id)}">Ver</button>
              <button type="button" class="botao" data-fc-sk-usar="${txt(x.id)}">${selecao.skill?.id === x.id ? '✓ Selecionada' : 'Usar'}</button>
            </div>
          </div>`).join('')}</div>` : '<p class="dica">Nenhuma skill encontrada.</p>';
      };
      await carregar();
      body.querySelector('#fc-sk-q').addEventListener('input', (e) => { filtros.skQ = e.target.value; carregar().catch(() => {}); });
      lista.addEventListener('click', async (e) => {
        const ver = e.target.closest('[data-fc-sk-ver]');
        if (ver) {
          try {
            skillAberta = await apiJson(`/api/fabrica/skill/${encodeURIComponent(ver.dataset.fcSkVer)}`);
            desenharPromptsESkills(box);
          } catch (err) { if (typeof avisar === 'function') avisar(err.message); }
          return;
        }
        const usar = e.target.closest('[data-fc-sk-usar]');
        if (usar) {
          selecao.skill = { id: usar.dataset.fcSkUsar, nome: usar.dataset.fcSkUsar };
          aba = 'produzir';
          desenhar();
        }
      });
    }
  }

  async function desenhar() {
    const raiz = $raiz();
    if (!raiz) return;
    raiz.innerHTML = htmlShell();
    raiz.querySelectorAll('[data-fc-aba]').forEach((b) => {
      b.onclick = () => { aba = b.dataset.fcAba; desenhar(); };
    });
    const box = raiz.querySelector('#fc-conteudo');
    if (aba === 'produzir') {
      desenharProduzir(box);
      box.querySelectorAll('[data-fc-ir]').forEach((b) => {
        b.onclick = () => { aba = b.dataset.fcIr; desenhar(); };
      });
      box.querySelectorAll('[data-fc-clear]').forEach((b) => {
        b.onclick = () => { selecao[b.dataset.fcClear] = null; desenharProduzir(box); };
      });
      box.querySelectorAll('[data-fc-clear-ef]').forEach((b) => {
        b.onclick = () => { selecao.efeitos = selecao.efeitos.filter((x) => x.id !== b.dataset.fcClearEf); desenharProduzir(box); };
      });
    } else if (aba === 'meus') await desenharMeus(box);
    else if (aba === 'formatos') await desenharFormatos(box);
    else if (aba === 'visuais') await desenharVisuais(box);
    else if (aba === 'efeitos') await desenharEfeitos(box);
    else if (aba === 'prompts') await desenharPromptsESkills(box);
  }

  async function abrir() {
    if (!resumo || !montada) await carregarResumo();
    montada = true;
    await desenhar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { carregarResumo(); });
  else carregarResumo();

  return { abrir };
})();
