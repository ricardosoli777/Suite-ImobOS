// imobOS Studio — FÁBRICA DE CRIATIVOS (Vitrine do Catálogo + Criação em 2 passos)
const FC = (() => {
  let resumo = null;
  let aba = 'meus'; // meus | formatos | visuais | efeitos | skills
  let subEfeitos = 'efeitos'; // efeitos | sons
  let subSkills = 'skills';   // skills | prompts
  let sonsDados = null;
  let filtroSons = '';        // '' | musica | efeito
  let player = null;
  let tocandoId = null;

  let modalAberto = false;
  let modalPasso = 1;         // 1 = briefing | 2 = revisar & enfileirar
  let abaRev = 'roteiro';     // roteiro | ganchos | som | legenda | ads
  let lightbox = null;        // { src, alt }
  let skillAberta = null;     // { id, conteudo }
  let gerando = false;
  let produzindo = false;

  const selecao = {
    meuEstilo: null,  // { id, numero, nome, funil }
    formato: null,    // { id, numero, nome, funil }
    visual: null,     // { id, numero, nome, categoria }
    efeitos: [],      // [{ id, nome, familia }]
    trilha: null,     // { id, nome, tipo }
    prompt: null,     // { slug, category }
    skill: null,      // { id, nome }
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
    q: '',
    meusLinha: '',
    fmtFunil: '',
    visCat: '',
    efFam: '',
    prCat: '',
  };

  const cache = { meus: null, formatos: null, visuais: null, efeitos: null, prompts: null, skills: null };
  let buscaTimer = null;

  const $raiz = () => document.querySelector('#fc-raiz');
  const txt = (v) => esc(v == null ? '' : String(v));
  const tempo = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  async function apiJson(url, opts) {
    const r = await fetch(url, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  }

  function pararAudio() {
    if (player) { try { player.pause(); } catch {} }
    tocandoId = null;
    document.querySelectorAll('.fc-play.tocando').forEach((b) => { b.classList.remove('tocando'); b.textContent = '▶'; });
  }

  function parar() {
    pararAudio();
    modalAberto = false;
    lightbox = null;
    const portal = document.querySelector('#fc-overlays');
    if (portal) portal.innerHTML = '';
  }

  function obterPortalOverlays() {
    let portal = document.querySelector('#fc-overlays');
    if (!portal) {
      portal = document.createElement('div');
      portal.id = 'fc-overlays';
      document.body.appendChild(portal);
    }
    return portal;
  }

  function focarModal() {
    requestAnimationFrame(() => {
      const el = document.querySelector(modalPasso === 1 ? '#fc-tema' : '#fc-res-titulo');
      if (el) el.focus();
    });
  }

  function tocarSom(item, btn) {
    const igual = tocandoId === item.id;
    pararAudio();
    if (igual) return;
    if (!player) {
      player = new Audio();
      player.onended = parar;
    }
    player.src = item.url;
    player.volume = Math.min(1, (item.volume ?? 100) / 100);
    player.currentTime = 0;
    player.play().catch(() => {});
    tocandoId = item.id;
    if (btn) { btn.classList.add('tocando'); btn.textContent = '■'; }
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

  async function carregarSons() {
    if (sonsDados) return sonsDados;
    try {
      const d = await apiJson('/api/sons');
      sonsDados = {
        musicas: (d.musicas || []).map((x) => ({ ...x, tipo: 'musica' })),
        efeitos: (d.efeitos || []).map((x) => ({ ...x, tipo: 'efeito' })),
      };
    } catch {
      sonsDados = { musicas: [], efeitos: [] };
    }
    return sonsDados;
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
      trilhaId: selecao.trilha?.id || null,
      trilhaNome: selecao.trilha?.nome || null,
      promptSlug: selecao.prompt?.slug || null,
      skillId: selecao.skill?.id || null,
    };
  }

  function pillsArray() {
    const out = [];
    if (selecao.meuEstilo) out.push({ key: 'meuEstilo', label: `#${selecao.meuEstilo.numero} ${selecao.meuEstilo.nome}` });
    if (selecao.formato) out.push({ key: 'formato', label: `#${selecao.formato.numero} ${selecao.formato.nome}` });
    if (selecao.visual) out.push({ key: 'visual', label: `${selecao.visual.numero} ${selecao.visual.nome}` });
    if (selecao.trilha) out.push({ key: 'trilha', label: `Áudio: ${selecao.trilha.nome}` });
    for (const e of selecao.efeitos) out.push({ key: `ef:${e.id}`, label: `Efeito: ${e.nome}` });
    if (selecao.prompt) out.push({ key: 'prompt', label: `Prompt: ${selecao.prompt.slug}` });
    if (selecao.skill) out.push({ key: 'skill', label: `Skill: ${selecao.skill.id}` });
    return out;
  }

  function limparChave(key) {
    if (key.startsWith('ef:')) selecao.efeitos = selecao.efeitos.filter((x) => x.id !== key.slice(3));
    else selecao[key] = null;
  }

  function limparReceita() {
    selecao.meuEstilo = null;
    selecao.formato = null;
    selecao.visual = null;
    selecao.efeitos = [];
    selecao.trilha = null;
    selecao.prompt = null;
    selecao.skill = null;
  }

  function htmlPills(pills) {
    return pills.map((p) => `<span class="fc-pill">${txt(p.label)}<button type="button" data-fc-rm="${txt(p.key)}" title="Remover">×</button></span>`).join('');
  }

  function htmlDock() {
    const pills = pillsArray();
    if (!pills.length) return '';
    return `<div class="fc-dock">
      <div class="fc-dock-pills">${htmlPills(pills)}</div>
      <div class="fc-dock-acoes">
        <button type="button" class="botao fantasma" id="fc-dock-limpar">Limpar</button>
        <button type="button" class="botao" id="fc-dock-criar">✨ Criar criativo (${pills.length})</button>
      </div>
    </div>`;
  }

  function htmlLightbox() {
    if (!lightbox) return '';
    return `<div class="fc-lightbox" id="fc-lightbox">
      <img src="${txt(lightbox.src)}" alt="${txt(lightbox.alt)}">
      <span>${txt(lightbox.alt)} · clique para fechar</span>
    </div>`;
  }

  function htmlModal() {
    if (!modalAberto) return '';
    const pills = pillsArray();
    const legLen = (resultado.legendaInstagram || '').length;
    const temConf = /\[CONFIRMAR\]/i.test(`${resultado.roteiro}\n${resultado.legendaInstagram}\n${resultado.copyMetaAds}`);

    const corpoPasso1 = `
      <div class="fc-campo-bloco">
        <label>Receita selecionada na vitrine</label>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${pills.length ? htmlPills(pills) : '<span class="dica" style="margin:0">Nenhum item selecionado ainda — feche o modal para escolher na vitrine ou gere mesmo assim.</span>'}</div>
      </div>
      <div class="fc-campo-bloco">
        <label for="fc-tema">Tema / Oferta / Empreendimento *</label>
        <textarea class="campo" id="fc-tema" placeholder="Ex.: Lançamento de apartamentos 2 quartos com varanda gourmet perto do metrô">${txt(briefing.tema)}</textarea>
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
          <label for="fc-duracao">Duração / Zona segura</label>
          <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:6px">
            <select class="campo" id="fc-duracao">
              ${['20', '30', '45', '60'].map((d) => `<option value="${d}" ${briefing.duracao === d ? 'selected' : ''}>${d} s</option>`).join('')}
            </select>
            <select class="campo" id="fc-zona">
              <option value="reels" ${briefing.zonaSegura === 'reels' ? 'selected' : ''}>Reels (y 420–1250)</option>
              <option value="feed45" ${briefing.zonaSegura === 'feed45' ? 'selected' : ''}>Feed 4:5 (y 285–1635)</option>
            </select>
          </div>
        </div>
      </div>
      <div class="fc-form-linha">
        <div class="fc-campo-bloco">
          <label for="fc-chamada">CTA desejada</label>
          <input class="campo" id="fc-chamada" placeholder="Ex.: Comente VISITA ou Saiba mais" value="${txt(briefing.chamada)}">
        </div>
        <div class="fc-campo-bloco">
          <label for="fc-obs">Observações / Restrições</label>
          <input class="campo" id="fc-obs" placeholder="Ex.: Sem citar preço, foco no lazer" value="${txt(briefing.observacoes)}">
        </div>
      </div>`;

    const abasRev = [
      ['roteiro', 'Roteiro'],
      ...(briefing.entrega === 'lote-ab' || resultado.ganchosAb ? [['ganchos', 'Ganchos A/B']] : []),
      ['som', 'Som & Efeitos'],
      ['legenda', 'Legenda Instagram'],
      ['ads', 'Copy Ads'],
    ];
    let campoRev = '';
    if (abaRev === 'roteiro') {
      campoRev = `<div class="fc-campo-bloco"><label for="fc-res-roteiro">Roteiro / Slides</label><textarea class="campo fc-rot" id="fc-res-roteiro">${txt(resultado.roteiro)}</textarea></div>`;
    } else if (abaRev === 'ganchos') {
      campoRev = `<div class="fc-campo-bloco"><label for="fc-res-ganchos">Ganchos A/B (G1, G2, G3)</label><textarea class="campo fc-rot" id="fc-res-ganchos" placeholder="G1: …&#10;G2: …&#10;G3: …">${txt(resultado.ganchosAb)}</textarea></div>`;
    } else if (abaRev === 'som') {
      campoRev = `<div class="fc-campo-bloco"><label for="fc-res-plano">Plano de efeitos e som</label><textarea class="campo fc-rot" id="fc-res-plano">${txt(resultado.planoEfeitos)}</textarea></div>`;
    } else if (abaRev === 'legenda') {
      campoRev = `<div class="fc-campo-bloco"><label for="fc-res-legenda">Legenda orgânica (Instagram)</label><textarea class="campo fc-rot" id="fc-res-legenda">${txt(resultado.legendaInstagram)}</textarea>
        <div class="fc-meta-leg ${legLen > 2200 || temConf ? 'alerta' : ''}" id="fc-leg-meta"><span>${legLen} / 2200 caracteres</span><span>${temConf ? '⚠ Contém [CONFIRMAR] — revise antes de postar' : (legLen > 2200 ? '⚠ Acima do limite' : '')}</span></div></div>`;
    } else {
      campoRev = `<div class="fc-campo-bloco"><label for="fc-res-ads">Copy Meta Ads (separada da legenda orgânica)</label><textarea class="campo fc-rot" id="fc-res-ads">${txt(resultado.copyMetaAds)}</textarea></div>`;
    }

    const corpoPasso2 = `
      <div class="fc-campo-bloco">
        <label for="fc-res-titulo">Título do projeto</label>
        <input class="campo" id="fc-res-titulo" value="${txt(resultado.titulo)}" placeholder="Ex.: Lançamento Vista Verde">
      </div>
      <div class="fc-chips" style="margin-bottom:2px">
        ${abasRev.map(([id, rot]) => `<button type="button" class="fc-chip ${abaRev === id ? 'sel' : ''}" data-fc-rev="${id}">${rot}</button>`).join('')}
      </div>
      ${campoRev}`;

    return `<div class="fc-modal-bg" id="fc-modal-bg">
      <div class="fc-modal" role="dialog" aria-modal="true" aria-label="Criar criativo">
        <div class="fc-modal-topo">
          <h2>${modalPasso === 1 ? '✨ Criar criativo — 1. Briefing' : '✨ Criar criativo — 2. Revisar e enfileirar'}</h2>
          <div style="display:flex;gap:6px;align-items:center">
            <button type="button" class="fc-chip ${modalPasso === 1 ? 'sel' : ''}" id="fc-ir-p1">1. Briefing</button>
            <button type="button" class="fc-chip ${modalPasso === 2 ? 'sel' : ''}" id="fc-ir-p2">2. Revisar</button>
            <button type="button" class="botao fantasma" id="fc-modal-fechar" style="padding:5px 10px">✕</button>
          </div>
        </div>
        <div class="fc-modal-corpo">
          ${modalPasso === 1 ? corpoPasso1 : corpoPasso2}
          <div class="fc-msg ${resultado.msgTipo}">${txt(resultado.msg)}</div>
        </div>
        <div class="fc-modal-rodape">
          ${modalPasso === 1
            ? `<button type="button" class="botao fantasma" id="fc-modal-voltar-vitrine">← Voltar ao catálogo</button>
               <button type="button" class="botao" id="fc-gerar" ${gerando ? 'disabled' : ''}>${gerando ? '<span class="girando"></span> Gerando com sua IA…' : '✨ Gerar roteiro, som e copy'}</button>`
            : `<div style="display:flex;gap:8px;flex-wrap:wrap">
                 <button type="button" class="botao fantasma" id="fc-modal-editar-brief">← Ajustar briefing</button>
                 <button type="button" class="botao fantasma" id="fc-ver-lista">Ver Meus vídeos</button>
               </div>
               <div style="display:flex;gap:8px;flex-wrap:wrap">
                 <button type="button" class="botao fantasma" id="fc-produzir-carrossel" ${produzindo ? 'disabled' : ''}>🖼️ Enviar Carrossel</button>
                 <button type="button" class="botao" id="fc-produzir" ${produzindo ? 'disabled' : ''}>${produzindo ? '<span class="girando"></span> Enfileirando…' : (briefing.entrega === 'lote-ab' ? '🎬 Enfileirar lote A/B (3)' : '🎬 Enviar para fila')}</button>
               </div>`}
        </div>
      </div>
    </div>`;
  }

  function htmlCardEstilo(x, tipo) {
    const isMeu = tipo === 'meu';
    const isFmt = tipo === 'fmt';
    const isVis = tipo === 'vis';
    const numTxt = isMeu ? `#${x.numero}` : isVis ? x.numero : String(x.numero || '—');
    const clsBig = isMeu ? 'meu' : isVis ? 'visual' : 'oficial';
    const sel = isMeu ? selecao.meuEstilo?.id === x.id : isFmt ? selecao.formato?.id === x.id : selecao.visual?.id === x.id;
    const imgs = (x.imagensUrls || []).length ? x.imagensUrls : (x.capaUrl ? [x.capaUrl] : []);
    const galeria = imgs.length
      ? `<div class="fc-media">${imgs.map((src, i) => `<img src="${txt(src)}" loading="lazy" alt="${txt(x.nome)} — quadro ${i + 1}" data-fc-zoom="${txt(src)}">`).join('')}</div>`
      : `<div class="fc-media-vazio">Sem prévia visual neste card</div>`;
    const selos = [
      x.funil ? `<span class="fc-selo destaque">${txt(x.funil)}</span>` : '',
      x.linha ? `<span class="fc-selo">${txt(x.linha)}</span>` : '',
      x.categoria ? `<span class="fc-selo destaque">${txt(x.categoria)}</span>` : '',
      x.skill ? `<span class="fc-selo">Skill: ${txt(x.skill.slice(0, 36))}</span>` : '',
      x.nivel_schwartz ? `<span class="fc-selo">Schwartz ${txt(x.nivel_schwartz)}</span>` : '',
    ].filter(Boolean).join('');

    const detalhes = [
      x.o_que_e && isMeu ? `<div><b>O que é:</b> ${txt(x.o_que_e)}</div>` : '',
      x.evitar_quando ? `<div><b>Evitar quando:</b> ${txt(x.evitar_quando)}</div>` : '',
      x.regra_tela ? `<div><b>Regra de tela:</b> ${txt(x.regra_tela)}</div>` : '',
      x.voz ? `<div><b>Voz:</b> ${txt(x.voz)}</div>` : '',
      x.nichos_bons?.length ? `<div><b>Nichos bons:</b> ${txt(x.nichos_bons.join(' · '))}</div>` : '',
      x.combina_com?.length ? `<div><b>Combina com:</b> ${txt(x.combina_com.join(', '))}</div>` : '',
      x.apelidos?.length ? `<div><b>Também atende por:</b> ${txt(x.apelidos.join(' · '))}</div>` : '',
      x.prompt_pt ? `<pre class="fc-prompt-pre">${txt(x.prompt_pt)}</pre>` : '',
    ].filter(Boolean).join('');

    const rotSel = sel ? '✓ Na receita' : (isVis ? '+ Combinar visual' : '+ Selecionar');
    return `<article class="fc-card ${sel ? 'sel' : ''}">
      <div class="fc-card-cab">
        <div class="fc-big ${clsBig}">${txt(numTxt)}</div>
        <div class="fc-card-tit">
          <h3>${txt(x.nome)}</h3>
          <div class="fc-selos">${selos}</div>
        </div>
      </div>
      ${galeria}
      <p class="fc-card-desc">${txt(x.quando_usar || x.o_que_e || '')}</p>
      ${detalhes ? `<details class="fc-detalhes"><summary>Detalhes, combinações e prompt</summary><div class="fc-detalhes-corpo">${detalhes}</div></details>` : ''}
      <div class="fc-card-rodape">
        <button type="button" class="botao ${sel ? '' : 'fantasma'}" data-fc-pick="${tipo}:${txt(x.id)}">${rotSel}</button>
        <button type="button" class="botao" data-fc-criar-com="${tipo}:${txt(x.id)}">✨ Criar com este</button>
      </div>
    </article>`;
  }

  function htmlShell() {
    const c = resumo?.contagens || {};
    const totalSons = sonsDados ? (sonsDados.musicas.length + sonsDados.efeitos.length) : 267;
    const abas = [
      ['meus', 'Meus Modelos', c.meusEstilos || 0],
      ['formatos', 'Catálogo Oficial', c.formatos || 0],
      ['visuais', 'Visuais V1–V50', c.visuais || 0],
      ['efeitos', 'Efeitos & Sons', (c.efeitos || 0) + totalSons],
      ['skills', 'Skills & Prompts', (c.skills || 0) + (c.prompts || 0)],
    ];
    const placeholders = {
      meus: 'Buscar modelo por número, nome ou nicho (ex.: 106, corretor, imóvel, tour)',
      formatos: 'Buscar formato oficial (ex.: 1, painel, plantão, dossiê, noir)',
      visuais: 'Buscar visual V1–V50 (ex.: V1, minimalismo, suíço, editorial, noir)',
      efeitos: subEfeitos === 'sons' ? 'Buscar trilha ou efeito sonoro (ex.: impact, whoosh, business)' : 'Buscar efeito de motion (ex.: gráfico, antes e depois, cta)',
      skills: subSkills === 'skills' ? 'Buscar skill (ex.: gancho, vsl, copy, remarketing)' : 'Buscar prompt MIT (ex.: canvas, 3d, logo, reel)',
    };
    const pillsCount = pillsArray().length;

    return `
      <div class="fc-topo">
        <div class="fc-cab">
          <div>
            <h1>Fábrica de <em>Criativos</em></h1>
            <p class="sub">Vitrine completa do seu acervo privado: modelos, formatos, visuais, efeitos, sons, skills e prompts.</p>
          </div>
          <div class="fc-cab-acoes">
            <button type="button" class="botao" id="fc-abrir-modal">✨ Criar criativo${pillsCount ? ` (${pillsCount})` : ''}</button>
          </div>
        </div>
        ${resumo && !resumo.ativo ? '<div class="aviso" style="margin-bottom:10px">O catálogo privado da Fábrica não está montado neste servidor (<code>STUDIO_FABRICA_DIR</code>).</div>' : ''}
        <div class="fc-busca-linha">
          <input class="campo" id="fc-q" type="search" placeholder="${placeholders[aba] || 'Buscar no catálogo…'}" value="${txt(filtros.q)}" autocomplete="off">
        </div>
        <div class="fc-tabs">
          ${abas.map(([id, rot, qtd]) => `<button type="button" class="fc-tab ${aba === id ? 'ativo' : ''}" data-fc-aba="${id}">${rot}${qtd ? ` <small>${qtd}</small>` : ''}</button>`).join('')}
        </div>
      </div>
      <div id="fc-conteudo"></div>`;
  }

  async function renderConteudo() {
    const box = document.querySelector('#fc-conteudo');
    if (!box) return;
    if (aba === 'meus') {
      const linhas = resumo?.linhas || [];
      const qs = new URLSearchParams();
      if (filtros.q.trim()) qs.set('q', filtros.q.trim());
      if (filtros.meusLinha) qs.set('linha', filtros.meusLinha);
      box.innerHTML = `<div class="fc-chips" id="fc-chips-linha">
          <button type="button" class="fc-chip ${filtros.meusLinha === '' ? 'sel' : ''}" data-v="">Todas as linhas</button>
          ${linhas.map((l) => `<button type="button" class="fc-chip ${filtros.meusLinha === l ? 'sel' : ''}" data-v="${txt(l)}">${txt(l)}</button>`).join('')}
        </div>
        <div id="fc-grade"><p class="dica"><span class="girando"></span> Carregando modelos…</p></div>`;
      const itens = await apiJson(`/api/fabrica/meus-estilos?${qs.toString()}`);
      cache.meus = itens;
      box.querySelector('#fc-grade').innerHTML = itens.length
        ? `<div class="fc-cards">${itens.map((x) => htmlCardEstilo(x, 'meu')).join('')}</div>`
        : '<p class="dica">Nenhum modelo encontrado para esse filtro.</p>';
      box.querySelector('#fc-chips-linha').onclick = (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        filtros.meusLinha = b.dataset.v; renderConteudo();
      };
    } else if (aba === 'formatos') {
      const qs = new URLSearchParams();
      if (filtros.q.trim()) qs.set('q', filtros.q.trim());
      if (filtros.fmtFunil) qs.set('funil', filtros.fmtFunil);
      box.innerHTML = `<div class="fc-chips" id="fc-chips-funil">
          ${['', 'Topo', 'Meio', 'Fundo', 'Remarketing'].map((f) => `<button type="button" class="fc-chip ${filtros.fmtFunil === f ? 'sel' : ''}" data-v="${f}">${f || 'Todos os funis'}</button>`).join('')}
        </div>
        <div id="fc-grade"><p class="dica"><span class="girando"></span> Carregando formatos…</p></div>`;
      const itens = await apiJson(`/api/fabrica/formatos?${qs.toString()}`);
      cache.formatos = itens;
      box.querySelector('#fc-grade').innerHTML = itens.length
        ? `<div class="fc-cards">${itens.map((x) => htmlCardEstilo(x, 'fmt')).join('')}</div>`
        : '<p class="dica">Nenhum formato encontrado para esse filtro.</p>';
      box.querySelector('#fc-chips-funil').onclick = (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        filtros.fmtFunil = b.dataset.v; renderConteudo();
      };
    } else if (aba === 'visuais') {
      const cats = resumo?.categoriasVisuais || [];
      const qs = new URLSearchParams();
      if (filtros.q.trim()) qs.set('q', filtros.q.trim());
      if (filtros.visCat) qs.set('categoria', filtros.visCat);
      box.innerHTML = `<div class="fc-chips" id="fc-chips-vis">
          <button type="button" class="fc-chip ${filtros.visCat === '' ? 'sel' : ''}" data-v="">Todas categorias</button>
          ${cats.map((c) => `<button type="button" class="fc-chip ${filtros.visCat === c ? 'sel' : ''}" data-v="${txt(c)}">${txt(c)}</button>`).join('')}
        </div>
        <div id="fc-grade"><p class="dica"><span class="girando"></span> Carregando visuais…</p></div>`;
      const itens = await apiJson(`/api/fabrica/visuais?${qs.toString()}`);
      cache.visuais = itens;
      box.querySelector('#fc-grade').innerHTML = itens.length
        ? `<div class="fc-cards">${itens.map((x) => htmlCardEstilo(x, 'vis')).join('')}</div>`
        : '<p class="dica">Nenhum visual encontrado.</p>';
      box.querySelector('#fc-chips-vis').onclick = (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        filtros.visCat = b.dataset.v; renderConteudo();
      };
    } else if (aba === 'efeitos') {
      const c = resumo?.contagens || {};
      const sons = await carregarSons();
      const totSons = sons.musicas.length + sons.efeitos.length;
      box.innerHTML = `<div class="fc-chips" id="fc-sub-ef">
          <button type="button" class="fc-chip ${subEfeitos === 'efeitos' ? 'sel' : ''}" data-sub="efeitos">Efeitos de motion (${c.efeitos || 0})</button>
          <button type="button" class="fc-chip ${subEfeitos === 'sons' ? 'sel' : ''}" data-sub="sons">Trilhas e efeitos sonoros (${totSons})</button>
        </div>
        <div id="fc-ef-body"></div>`;
      box.querySelector('#fc-sub-ef').onclick = (e) => {
        const b = e.target.closest('[data-sub]'); if (!b) return;
        pararAudio(); subEfeitos = b.dataset.sub; desenhar();
      };
      const body = box.querySelector('#fc-ef-body');
      if (subEfeitos === 'efeitos') {
        const fams = resumo?.familiasEfeitos || [];
        const qs = new URLSearchParams({ limite: '80' });
        if (filtros.q.trim()) qs.set('q', filtros.q.trim());
        if (filtros.efFam) qs.set('familia', filtros.efFam);
        body.innerHTML = `<div class="fc-chips" id="fc-chips-fam">
            <button type="button" class="fc-chip ${filtros.efFam === '' ? 'sel' : ''}" data-v="">Todas famílias</button>
            ${fams.map((f) => `<button type="button" class="fc-chip ${filtros.efFam === f ? 'sel' : ''}" data-v="${txt(f)}">${txt(f)}</button>`).join('')}
          </div>
          <div id="fc-lista"><p class="dica"><span class="girando"></span> Carregando efeitos…</p></div>`;
        const d = await apiJson(`/api/fabrica/efeitos?${qs.toString()}`);
        cache.efeitos = d.itens || [];
        body.querySelector('#fc-lista').innerHTML = `<p class="dica" style="margin:0 0 8px">Mostrando ${cache.efeitos.length} de ${d.total || 0} efeitos · <span id="fc-ef-cont">${selecao.efeitos.length}/5</span> na receita.</p>`
          + (cache.efeitos.length ? `<div class="fc-lista">${cache.efeitos.map((x) => {
            const ativo = selecao.efeitos.some((e) => e.id === x.id);
            return `<div class="fc-row ${ativo ? 'sel' : ''}">
              <div class="fc-row-esq"><div class="fc-row-txt">
                <div class="fc-row-titulo"><b>${txt(x.nome)}</b><span class="fc-selo">${txt(x.familia)}</span><code>${txt(x.id)}</code></div>
                <div class="fc-row-desc">${txt(x.relacao)}</div>
                ${x.gatilhos?.length ? `<div class="fc-row-desc" style="color:var(--texto-3)">Gatilhos: ${txt(x.gatilhos.slice(0, 3).join(' · '))}</div>` : ''}
              </div></div>
              <div class="fc-row-acoes"><button type="button" class="botao ${ativo ? '' : 'fantasma'}" data-fc-ef="${txt(x.id)}">${ativo ? '✓ Na receita' : '+ Incluir'}</button></div>
            </div>`;
          }).join('')}</div>` : '<p class="dica">Nenhum efeito encontrado.</p>');
        body.querySelector('#fc-chips-fam').onclick = (e) => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          filtros.efFam = b.dataset.v; renderConteudo();
        };
      } else {
        const todos = [...sons.musicas, ...sons.efeitos];
        const qn = semAcento(filtros.q).trim();
        const filtrados = todos.filter((x) => (!filtroSons || x.tipo === filtroSons) && (!qn || semAcento(`${x.id} ${x.nome} ${x.origem || ''}`).includes(qn)));
        const visiveis = filtrados.slice(0, 120);
        body.innerHTML = `<div class="fc-chips" id="fc-chips-som">
            <button type="button" class="fc-chip ${filtroSons === '' ? 'sel' : ''}" data-v="">Todos (${todos.length})</button>
            <button type="button" class="fc-chip ${filtroSons === 'musica' ? 'sel' : ''}" data-v="musica">Trilhas (${sons.musicas.length})</button>
            <button type="button" class="fc-chip ${filtroSons === 'efeito' ? 'sel' : ''}" data-v="efeito">Efeitos sonoros (${sons.efeitos.length})</button>
          </div>
          <p class="dica" style="margin:0 0 8px">Mostrando ${visiveis.length} de ${filtrados.length} áudios da Fábrica. Clique em ▶ para ouvir.</p>
          ${visiveis.length ? `<div class="fc-lista">${visiveis.map((x) => {
            const ativo = selecao.trilha?.id === x.id;
            const toc = tocandoId === x.id;
            return `<div class="fc-row ${ativo ? 'sel' : ''}">
              <div class="fc-row-esq">
                <button type="button" class="fc-play ${toc ? 'tocando' : ''}" data-fc-play="${txt(x.id)}" title="Ouvir">${toc ? '■' : '▶'}</button>
                <div class="fc-row-txt">
                  <div class="fc-row-titulo"><b>${txt(x.nome)}</b><span class="fc-selo">${x.tipo === 'musica' ? 'Trilha' : 'Efeito'}</span>${x.duracao ? `<span class="fc-selo">${tempo(x.duracao)}</span>` : ''}</div>
                  <div class="fc-row-desc">${txt(x.origem || 'Acervo Fábrica')} · <code>${txt(x.id)}</code></div>
                </div>
              </div>
              <div class="fc-row-acoes"><button type="button" class="botao ${ativo ? '' : 'fantasma'}" data-fc-som="${txt(x.id)}">${ativo ? '✓ Na receita' : '+ Usar'}</button></div>
            </div>`;
          }).join('')}</div>` : '<p class="dica">Nenhum áudio encontrado.</p>'}`;
        body.querySelector('#fc-chips-som').onclick = (e) => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          filtroSons = b.dataset.v; renderConteudo();
        };
      }
    } else if (aba === 'skills') {
      const c = resumo?.contagens || {};
      box.innerHTML = `<div class="fc-chips" id="fc-sub-sk">
          <button type="button" class="fc-chip ${subSkills === 'skills' ? 'sel' : ''}" data-sub="skills">Skills da Fábrica (${c.skills || 0})</button>
          <button type="button" class="fc-chip ${subSkills === 'prompts' ? 'sel' : ''}" data-sub="prompts">Prompts de animação MIT (${c.prompts || 0})</button>
        </div>
        <div id="fc-sk-body"></div>`;
      box.querySelector('#fc-sub-sk').onclick = (e) => {
        const b = e.target.closest('[data-sub]'); if (!b) return;
        subSkills = b.dataset.sub; desenhar();
      };
      const body = box.querySelector('#fc-sk-body');
      if (subSkills === 'skills') {
        const qs = new URLSearchParams();
        if (filtros.q.trim()) qs.set('q', filtros.q.trim());
        const itens = await apiJson(`/api/fabrica/skills?${qs.toString()}`);
        cache.skills = itens;
        body.innerHTML = `${skillAberta ? `<div class="bloco" style="margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <b>Skill: ${txt(skillAberta.id)}</b>
              <div style="display:flex;gap:6px">
                <button type="button" class="botao" data-fc-sk-usar="${txt(skillAberta.id)}">+ Usar na receita</button>
                <button type="button" class="botao fantasma" id="fc-sk-fechar">Fechar</button>
              </div>
            </div>
            <pre class="fc-skill-pre">${txt(skillAberta.conteudo)}</pre>
          </div>` : ''}
          ${itens.length ? `<div class="fc-lista">${itens.map((x) => {
            const ativo = selecao.skill?.id === x.id;
            return `<div class="fc-row ${ativo ? 'sel' : ''}">
              <div class="fc-row-esq"><div class="fc-row-txt">
                <div class="fc-row-titulo"><b>${txt(x.id)}</b></div>
                <div class="fc-row-desc">${txt(x.descricao)}</div>
              </div></div>
              <div class="fc-row-acoes">
                <button type="button" class="botao fantasma" data-fc-sk-ver="${txt(x.id)}">Ler</button>
                <button type="button" class="botao ${ativo ? '' : 'fantasma'}" data-fc-sk-usar="${txt(x.id)}">${ativo ? '✓ Na receita' : '+ Usar'}</button>
              </div>
            </div>`;
          }).join('')}</div>` : '<p class="dica">Nenhuma skill encontrada.</p>'}`;
        body.querySelector('#fc-sk-fechar')?.addEventListener('click', () => { skillAberta = null; renderConteudo(); });
      } else {
        const cats = resumo?.categoriasPrompts || [];
        const qs = new URLSearchParams({ limite: '50' });
        if (filtros.q.trim()) qs.set('q', filtros.q.trim());
        if (filtros.prCat) qs.set('categoria', filtros.prCat);
        const d = await apiJson(`/api/fabrica/prompts?${qs.toString()}`);
        cache.prompts = d.itens || [];
        body.innerHTML = `<div class="fc-chips" id="fc-chips-pr">
            <button type="button" class="fc-chip ${filtros.prCat === '' ? 'sel' : ''}" data-v="">Todas categorias</button>
            ${cats.map((k) => `<button type="button" class="fc-chip ${filtros.prCat === k ? 'sel' : ''}" data-v="${txt(k)}">${txt(k)}</button>`).join('')}
          </div>
          <p class="dica" style="margin:0 0 8px">Mostrando ${cache.prompts.length} de ${d.total || 0} prompts MIT.</p>
          ${cache.prompts.length ? `<div class="fc-lista">${cache.prompts.map((x) => {
            const ativo = selecao.prompt?.slug === x.slug;
            return `<div class="fc-row ${ativo ? 'sel' : ''}">
              <div class="fc-row-esq"><div class="fc-row-txt">
                <div class="fc-row-titulo"><b>${txt(x.slug)}</b><span class="fc-selo">${txt(x.category)}</span>${(x.tech_tags || []).slice(0, 3).map((t) => `<span class="fc-selo">${txt(t)}</span>`).join('')}</div>
                <div class="fc-row-prompt">${txt(x.prompt.slice(0, 380))}</div>
              </div></div>
              <div class="fc-row-acoes"><button type="button" class="botao ${ativo ? '' : 'fantasma'}" data-fc-pr="${txt(x.slug)}">${ativo ? '✓ Na receita' : '+ Usar'}</button></div>
            </div>`;
          }).join('')}</div>` : '<p class="dica">Nenhum prompt encontrado.</p>'}`;
        body.querySelector('#fc-chips-pr').onclick = (e) => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          filtros.prCat = b.dataset.v; renderConteudo();
        };
      }
    }
  }

  function ligarEventosModal(portal) {
    const bg = portal.querySelector('#fc-modal-bg');
    if (!bg) return;
    const fechar = () => { modalAberto = false; desenharOverlays(); };
    bg.addEventListener('click', (e) => { if (e.target === bg) fechar(); });
    portal.querySelector('#fc-modal-fechar')?.addEventListener('click', fechar);
    portal.querySelector('#fc-modal-voltar-vitrine')?.addEventListener('click', fechar);
    portal.querySelector('#fc-ver-lista')?.addEventListener('click', () => {
      modalAberto = false;
      desenharOverlays();
      if (typeof irPara === 'function') irPara('lista');
    });
    portal.querySelector('#fc-ir-p1')?.addEventListener('click', () => { modalPasso = 1; desenharOverlays(); focarModal(); });
    portal.querySelector('#fc-ir-p2')?.addEventListener('click', () => { modalPasso = 2; desenharOverlays(); focarModal(); });
    portal.querySelector('#fc-modal-editar-brief')?.addEventListener('click', () => { modalPasso = 1; desenharOverlays(); focarModal(); });
    portal.querySelectorAll('[data-fc-rev]').forEach((b) => { b.onclick = () => { abaRev = b.dataset.fcRev; desenharOverlays(); }; });

    const bind = (sel, obj, key, fn) => {
      const el = portal.querySelector(sel);
      if (!el) return;
      const on = () => { obj[key] = el.value; if (fn) fn(); };
      el.addEventListener('input', on);
      el.addEventListener('change', on);
    };
    bind('#fc-tema', briefing, 'tema');
    bind('#fc-publico', briefing, 'publico');
    bind('#fc-funil', briefing, 'funil');
    bind('#fc-entrega', briefing, 'entrega');
    bind('#fc-duracao', briefing, 'duracao');
    bind('#fc-zona', briefing, 'zonaSegura');
    bind('#fc-chamada', briefing, 'chamada');
    bind('#fc-obs', briefing, 'observacoes');
    bind('#fc-res-titulo', resultado, 'titulo');
    bind('#fc-res-roteiro', resultado, 'roteiro');
    bind('#fc-res-ganchos', resultado, 'ganchosAb');
    bind('#fc-res-plano', resultado, 'planoEfeitos');
    bind('#fc-res-ads', resultado, 'copyMetaAds');
    bind('#fc-res-legenda', resultado, 'legendaInstagram', () => {
      const m = portal.querySelector('#fc-leg-meta');
      if (!m) return;
      const n = resultado.legendaInstagram.length;
      const c = /\[CONFIRMAR\]/i.test(`${resultado.roteiro}\n${resultado.legendaInstagram}\n${resultado.copyMetaAds}`);
      m.className = 'fc-meta-leg' + (n > 2200 || c ? ' alerta' : '');
      m.innerHTML = `<span>${n} / 2200 caracteres</span><span>${c ? '⚠ Contém [CONFIRMAR] — revise antes de postar' : (n > 2200 ? '⚠ Acima do limite' : '')}</span>`;
    });

    portal.querySelector('#fc-gerar')?.addEventListener('click', async () => {
      if (!briefing.tema.trim()) {
        resultado.msg = 'Escreva o tema, oferta ou empreendimento.';
        resultado.msgTipo = 'erro';
        desenharOverlays(); return;
      }
      gerando = true;
      resultado.msg = 'Consultando sua IA com a receita e regras da Fábrica…';
      resultado.msgTipo = '';
      desenharOverlays();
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
        resultado.msg = 'Pronto! Revise as abas e clique em Enviar para fila.';
        resultado.msgTipo = 'ok';
        modalPasso = 2;
        abaRev = 'roteiro';
      } catch (e) {
        resultado.msg = e.message;
        resultado.msgTipo = 'erro';
      } finally {
        gerando = false;
        desenharOverlays();
      }
    });

    const enviarFila = async (forcarCarrossel) => {
      if (!resultado.roteiro.trim()) {
        resultado.msg = 'Gere ou escreva o roteiro antes de enfileirar.';
        resultado.msgTipo = 'erro';
        desenharOverlays(); return;
      }
      produzindo = true;
      resultado.msg = 'Enfileirando na VPS…';
      resultado.msgTipo = '';
      desenharOverlays();
      try {
        const d = await apiJson('/api/fabrica/produzir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: resultado.titulo || briefing.tema.slice(0, 60),
            entrega: forcarCarrossel ? 'carrossel' : briefing.entrega,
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
        resultado.msg = `${(d.criados || []).length} projeto(s) na fila! Veja em "Meus vídeos".`;
        resultado.msgTipo = 'ok';
        if (typeof carregarLista === 'function') carregarLista();
      } catch (e) {
        resultado.msg = e.message;
        resultado.msgTipo = 'erro';
      } finally {
        produzindo = false;
        desenharOverlays();
      }
    };
    portal.querySelector('#fc-produzir')?.addEventListener('click', () => enviarFila(false));
    portal.querySelector('#fc-produzir-carrossel')?.addEventListener('click', () => enviarFila(true));
  }

  function desenharOverlays() {
    const portal = obterPortalOverlays();
    const ativa = document.querySelector('#tela-fabrica')?.classList.contains('ativa');
    if (!ativa) {
      portal.innerHTML = '';
      return;
    }
    portal.innerHTML = htmlDock() + htmlModal() + htmlLightbox();
    portal.querySelector('#fc-dock-criar')?.addEventListener('click', () => { modalAberto = true; desenharOverlays(); focarModal(); });
    portal.querySelector('#fc-dock-limpar')?.addEventListener('click', () => { limparReceita(); atualizarSelecaoVisual(); });
    portal.querySelectorAll('[data-fc-rm]').forEach((b) => {
      b.onclick = () => { limparChave(b.dataset.fcRm); atualizarSelecaoVisual(); };
    });
    portal.querySelector('#fc-lightbox')?.addEventListener('click', () => { lightbox = null; desenharOverlays(); });
    ligarEventosModal(portal);
  }

  function atualizarSelecaoVisual() {
    const raiz = $raiz();
    if (raiz) {
      const btnAbrir = raiz.querySelector('#fc-abrir-modal');
      if (btnAbrir) {
        const pillsCount = pillsArray().length;
        btnAbrir.textContent = `✨ Criar criativo${pillsCount ? ` (${pillsCount})` : ''}`;
      }
      raiz.querySelectorAll('[data-fc-pick]').forEach((btn) => {
        const [tipo, id] = btn.dataset.fcPick.split(':');
        const sel = tipo === 'meu'
          ? selecao.meuEstilo?.id === id
          : tipo === 'fmt'
            ? selecao.formato?.id === id
            : selecao.visual?.id === id;
        btn.classList.toggle('fantasma', !sel);
        btn.textContent = sel ? '✓ Na receita' : (tipo === 'vis' ? '+ Combinar visual' : '+ Selecionar');
        btn.closest('.fc-card')?.classList.toggle('sel', sel);
      });
      raiz.querySelectorAll('[data-fc-ef]').forEach((btn) => {
        const sel = selecao.efeitos.some((x) => x.id === btn.dataset.fcEf);
        btn.classList.toggle('fantasma', !sel);
        btn.textContent = sel ? '✓ Na receita' : '+ Incluir';
        btn.closest('.fc-row')?.classList.toggle('sel', sel);
      });
      const efCont = raiz.querySelector('#fc-ef-cont');
      if (efCont) efCont.textContent = `${selecao.efeitos.length}/5`;
      raiz.querySelectorAll('[data-fc-som]').forEach((btn) => {
        const sel = selecao.trilha?.id === btn.dataset.fcSom;
        btn.classList.toggle('fantasma', !sel);
        btn.textContent = sel ? '✓ Na receita' : '+ Usar';
        btn.closest('.fc-row')?.classList.toggle('sel', sel);
      });
      raiz.querySelectorAll('[data-fc-sk-usar]').forEach((btn) => {
        const sel = selecao.skill?.id === btn.dataset.fcSkUsar;
        btn.classList.toggle('fantasma', !sel);
        btn.textContent = sel ? '✓ Na receita' : (btn.closest('.fc-row') ? '+ Usar' : '+ Usar na receita');
        btn.closest('.fc-row')?.classList.toggle('sel', sel);
      });
      raiz.querySelectorAll('[data-fc-pr]').forEach((btn) => {
        const sel = selecao.prompt?.slug === btn.dataset.fcPr;
        btn.classList.toggle('fantasma', !sel);
        btn.textContent = sel ? '✓ Na receita' : '+ Usar';
        btn.closest('.fc-row')?.classList.toggle('sel', sel);
      });
    }
    desenharOverlays();
  }

  function selecionarItem(token) {
    const [tipo, id] = token.split(':');
    if (tipo === 'meu') {
      const x = (cache.meus || []).find((it) => it.id === id); if (!x) return;
      selecao.meuEstilo = selecao.meuEstilo?.id === x.id ? null : { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil };
      if (selecao.meuEstilo) selecao.formato = null;
    } else if (tipo === 'fmt') {
      const x = (cache.formatos || []).find((it) => it.id === id); if (!x) return;
      selecao.formato = selecao.formato?.id === x.id ? null : { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil };
      if (selecao.formato) selecao.meuEstilo = null;
    } else if (tipo === 'vis') {
      const x = (cache.visuais || []).find((it) => it.id === id); if (!x) return;
      selecao.visual = selecao.visual?.id === x.id ? null : { id: x.id, numero: x.numero, nome: x.nome, categoria: x.categoria };
    }
  }

  async function desenhar() {
    const raiz = $raiz();
    if (!raiz) return;
    raiz.innerHTML = htmlShell();

    raiz.querySelectorAll('[data-fc-aba]').forEach((b) => {
      b.onclick = () => { pararAudio(); aba = b.dataset.fcAba; desenhar(); };
    });
    const qInput = raiz.querySelector('#fc-q');
    if (qInput) {
      qInput.addEventListener('input', (e) => {
        filtros.q = e.target.value;
        clearTimeout(buscaTimer);
        buscaTimer = setTimeout(() => { renderConteudo().catch(() => {}); }, 160);
      });
    }
    raiz.querySelector('#fc-abrir-modal')?.addEventListener('click', () => { modalAberto = true; desenharOverlays(); focarModal(); });

    const conteudo = raiz.querySelector('#fc-conteudo');
    conteudo.onclick = async (e) => {
      const zoom = e.target.closest('[data-fc-zoom]');
      if (zoom) { lightbox = { src: zoom.dataset.fcZoom, alt: zoom.alt || 'Prévia' }; desenharOverlays(); return; }

      const pick = e.target.closest('[data-fc-pick]');
      if (pick) { selecionarItem(pick.dataset.fcPick); atualizarSelecaoVisual(); return; }

      const criarCom = e.target.closest('[data-fc-criar-com]');
      if (criarCom) {
        const [tipo, id] = criarCom.dataset.fcCriarCom.split(':');
        if (tipo === 'meu') {
          const x = (cache.meus || []).find((it) => it.id === id);
          if (x) { selecao.meuEstilo = { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil }; selecao.formato = null; }
        } else if (tipo === 'fmt') {
          const x = (cache.formatos || []).find((it) => it.id === id);
          if (x) { selecao.formato = { id: x.id, numero: x.numero, nome: x.nome, funil: x.funil }; selecao.meuEstilo = null; }
        } else if (tipo === 'vis') {
          const x = (cache.visuais || []).find((it) => it.id === id);
          if (x) selecao.visual = { id: x.id, numero: x.numero, nome: x.nome, categoria: x.categoria };
        }
        modalAberto = true; modalPasso = 1; atualizarSelecaoVisual(); focarModal(); return;
      }

      const ef = e.target.closest('[data-fc-ef]');
      if (ef) {
        const id = ef.dataset.fcEf;
        const idx = selecao.efeitos.findIndex((x) => x.id === id);
        if (idx >= 0) selecao.efeitos.splice(idx, 1);
        else if (selecao.efeitos.length < 5) {
          const x = (cache.efeitos || []).find((it) => it.id === id);
          if (x) selecao.efeitos.push({ id: x.id, nome: x.nome, familia: x.familia });
        } else if (typeof avisar === 'function') {
          avisar('Selecione no máximo 5 efeitos por criativo.'); return;
        }
        atualizarSelecaoVisual(); return;
      }

      const play = e.target.closest('[data-fc-play]');
      if (play && sonsDados) {
        const item = [...sonsDados.musicas, ...sonsDados.efeitos].find((x) => x.id === play.dataset.fcPlay);
        if (item) tocarSom(item, play);
        return;
      }

      const som = e.target.closest('[data-fc-som]');
      if (som && sonsDados) {
        const item = [...sonsDados.musicas, ...sonsDados.efeitos].find((x) => x.id === som.dataset.fcSom);
        if (item) {
          selecao.trilha = selecao.trilha?.id === item.id ? null : { id: item.id, nome: item.nome, tipo: item.tipo };
          atualizarSelecaoVisual();
        }
        return;
      }

      const skVer = e.target.closest('[data-fc-sk-ver]');
      if (skVer) {
        try {
          skillAberta = await apiJson(`/api/fabrica/skill/${encodeURIComponent(skVer.dataset.fcSkVer)}`);
          renderConteudo();
        } catch (err) { if (typeof avisar === 'function') avisar(err.message); }
        return;
      }

      const skUsar = e.target.closest('[data-fc-sk-usar]');
      if (skUsar) {
        const id = skUsar.dataset.fcSkUsar;
        selecao.skill = selecao.skill?.id === id ? null : { id, nome: id };
        atualizarSelecaoVisual(); return;
      }

      const pr = e.target.closest('[data-fc-pr]');
      if (pr) {
        const x = (cache.prompts || []).find((it) => it.slug === pr.dataset.fcPr);
        if (x) {
          selecao.prompt = selecao.prompt?.slug === x.slug ? null : { slug: x.slug, category: x.category };
          atualizarSelecaoVisual();
        }
      }
    };

    desenharOverlays();
    await renderConteudo();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (lightbox) {
      lightbox = null;
      desenharOverlays();
    } else if (modalAberto) {
      modalAberto = false;
      desenharOverlays();
    }
  });

  async function abrir() {
    if (!resumo) await carregarResumo();
    await desenhar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { carregarResumo(); });
  else carregarResumo();

  return { abrir, parar };
})();
