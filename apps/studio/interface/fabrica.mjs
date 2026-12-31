// =====================================================================================
// imobOS Studio — FÁBRICA DE CRIATIVOS (leitor privado somente leitura + produção guiada)
// Os arquivos da Fábrica ficam fora do GitHub, montados somente leitura em STUDIO_FABRICA_DIR
// (ex.: /data/fabrica na VPS). Nenhuma gravação é feita nessa pasta.
// =====================================================================================
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { criarFabricaAnexos } from './fabrica-anexos.mjs';

export const pastaFabrica = () => (process.env.STUDIO_FABRICA_DIR || '').trim();

const normTxt = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const IMG_MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function urlImagemSegura(prefixo, rel) {
  const limpo = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!limpo) return '';
  const partes = [prefixo, ...limpo.split('/')].filter(Boolean);
  if (partes.some((p) => p === '.' || p === '..' || p.includes('\0'))) return '';
  const ext = path.extname(partes[partes.length - 1]).toLowerCase();
  if (!IMG_MIME[ext]) return '';
  return '/api/fabrica/img/' + partes.map(encodeURIComponent).join('/');
}

function lerJsonArquivo(arq, padrao) {
  try {
    return JSON.parse(fs.readFileSync(arq, 'utf8'));
  } catch {
    return padrao;
  }
}

function contarArquivos(dir) {
  if (!dir || !fs.existsSync(dir)) return 0;
  let total = 0;
  const pilha = [dir];
  while (pilha.length) {
    const atual = pilha.pop();
    let ents = [];
    try { ents = fs.readdirSync(atual, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) pilha.push(path.join(atual, e.name));
      else total++;
    }
  }
  return total;
}

function lerFrontmatterSkill(txt, fallbackId) {
  const s = String(txt || '').replace(/^\uFEFF/, '');
  let nome = fallbackId;
  let descricao = '';
  const fm = s.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    const mNome = fm[1].match(/^name:\s*(.+)$/m);
    const mDesc = fm[1].match(/^description:\s*(.+)$/m);
    if (mNome) nome = mNome[1].trim().replace(/^["']|["']$/g, '');
    if (mDesc) descricao = mDesc[1].trim().replace(/^["']|["']$/g, '');
  }
  if (!descricao) {
    const corpo = fm ? s.slice(fm[0].length) : s;
    const linha = corpo.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#') && !l.startsWith('|'));
    if (linha) descricao = linha.slice(0, 260);
  }
  return { nome: nome || fallbackId, descricao };
}

function resumirRegrasCasa(baseDir) {
  const refs = [
    path.join(baseDir, 'skills', 'regras-da-fabrica', 'references', 'producao-midia.md'),
    path.join(baseDir, 'skills', 'regras-da-fabrica', 'references', 'publicacao.md'),
  ];
  const out = [];
  for (const r of refs) {
    if (!fs.existsSync(r)) continue;
    try {
      const txt = fs.readFileSync(r, 'utf8').trim();
      out.push(`--- ${path.basename(r)} ---\n${txt.slice(0, 1400)}`);
    } catch {}
  }
  return out.join('\n\n');
}

export function extrairSecoes(texto) {
  const s = String(texto || '').replace(/\r\n/g, '\n');
  const marcadores = [
    ['titulo', 'T[ÍI]TULO'],
    ['ganchosAb', 'GANCHOS_AB'],
    ['roteiro', 'ROTEIRO'],
    ['planoEfeitos', 'PLANO_DE_EFEITOS_E_SOM'],
    ['legendaInstagram', 'LEGENDA_INSTAGRAM'],
    ['copyMetaAds', 'COPY_META_ADS'],
  ];
  const posicoes = [];
  for (const [chave, padrao] of marcadores) {
    const rx = new RegExp(`^${padrao}:\\s*`, 'im');
    const m = rx.exec(s);
    if (m) posicoes.push({ chave, start: m.index, bodyStart: m.index + m[0].length });
  }
  posicoes.sort((a, b) => a.start - b.start);
  const res = {
    titulo: '',
    ganchosAb: '',
    roteiro: '',
    planoEfeitos: '',
    legendaInstagram: '',
    copyMetaAds: '',
  };
  for (let i = 0; i < posicoes.length; i++) {
    const cur = posicoes[i];
    const end = i + 1 < posicoes.length ? posicoes[i + 1].start : s.length;
    res[cur.chave] = s.slice(cur.bodyStart, end).trim();
  }
  if (!res.roteiro && !res.legendaInstagram) {
    res.roteiro = s.trim();
  }
  return res;
}

export function extrairGanchos(bloco) {
  const txt = String(bloco || '').replace(/\r\n/g, '\n').trim();
  if (!txt) return [];
  const linhas = txt.split('\n').map((l) => l.trim()).filter(Boolean);
  const ganchos = [];
  for (const l of linhas) {
    const m = l.match(/^(?:[-*]\s*)?(G[123])\s*[:\-–—]\s*(.+)$/i);
    if (m) ganchos.push({ codigo: m[1].toUpperCase(), texto: m[2].trim() });
  }
  return ganchos.slice(0, 3);
}

function substituirGanchoNoRoteiro(roteiro, ganchoTexto) {
  const r = String(roteiro || '').trim();
  if (!ganchoTexto) return r;
  const rx = /^(\[0:0[0-3][–-][^\]]+\]\s*)(.+)$/m;
  if (rx.test(r)) return r.replace(rx, `$1${ganchoTexto}`);
  const linhas = r.split('\n');
  if (!linhas.length) return ganchoTexto;
  return [`[0:00–0:03] ${ganchoTexto}`, ...linhas].join('\n');
}

export function criarFabrica({
  pastaDoProjeto,
  editor,
  perguntarClaude,
  visuais,
  slug,
  lerBiblioteca = () => [],
  obterGDrive = () => null,
  pastaAnexos = '',
  log = () => {},
} = {}) {
  let cache = { dir: '', dados: null };
  const anexos = criarFabricaAnexos({
    ...(pastaAnexos ? { pastaDados: pastaAnexos } : {}),
    obterGDrive,
    log,
  });

  function carregar() {
    const baseDir = pastaFabrica();
    if (!baseDir || !fs.existsSync(baseDir)) return null;
    if (cache.dir === baseDir && cache.dados) return cache.dados;

    const efDir = path.join(baseDir, 'efeitos-e-estilos');
    const meusDir = path.join(efDir, 'meus-estilos');

    // 1. Meus Modelos (meus-estilos/*/FICHA.json)
    const meusRoot = path.resolve(meusDir);
    const resolverImgMeuEstilo = (entName, rel) => {
      const limpo = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (!limpo) return '';
      const candidatos = [limpo, `${entName}/${limpo}`, `${entName}/imagens/${limpo}`];
      for (const cand of candidatos) {
        const alvo = path.resolve(meusRoot, cand);
        if (alvo.startsWith(meusRoot + path.sep) && fs.existsSync(alvo) && fs.statSync(alvo).isFile()) {
          return urlImagemSegura('meus-estilos', cand);
        }
      }
      return urlImagemSegura('meus-estilos', limpo);
    };
    const meusEstilos = [];
    if (fs.existsSync(meusDir)) {
      let dirs = [];
      try { dirs = fs.readdirSync(meusDir, { withFileTypes: true }); } catch {}
      for (const ent of dirs) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const ficha = lerJsonArquivo(path.join(meusDir, ent.name, 'FICHA.json'), null);
        if (!ficha || typeof ficha !== 'object') continue;
        const imgs = Array.isArray(ficha.imagens)
          ? ficha.imagens.map((p) => resolverImgMeuEstilo(ent.name, p)).filter(Boolean)
          : [];
        const capaUrl = ficha.capa ? resolverImgMeuEstilo(ent.name, ficha.capa) : (imgs[0] || '');
        meusEstilos.push({
          id: ent.name,
          numero: Number(ficha.numero) || 999,
          nome: String(ficha.nome || ent.name),
          apelidos: Array.isArray(ficha.apelidos) ? ficha.apelidos : [],
          funil: String(ficha.funil || ''),
          nivel_schwartz: String(ficha.nivel_schwartz || ''),
          o_que_e: String(ficha.o_que_e || ''),
          quando_usar: String(ficha.quando_usar || ficha.quando_usar_em_anuncio || ''),
          nichos_bons: Array.isArray(ficha.nichos_bons) ? ficha.nichos_bons : [],
          evitar_quando: String(ficha.evitar_quando || ficha.quando_nao_usar || ''),
          combina_com: Array.isArray(ficha.combina_com) ? ficha.combina_com : [],
          prompt_pt: String(ficha.prompt_pt || ''),
          linha: String(ficha.linha || 'Outros'),
          receita_skill: String(ficha.receita_skill || ''),
          capaUrl,
          imagensUrls: imgs,
        });
      }
      meusEstilos.sort((a, b) => a.numero - b.numero || a.nome.localeCompare(b.nome));
    }

    // 2. Formatos (CATALOGO-ESTILOS-v2.json)
    const rawFormatos = lerJsonArquivo(path.join(efDir, 'CATALOGO-ESTILOS-v2.json'), []);
    const formatos = (Array.isArray(rawFormatos) ? rawFormatos : []).map((x) => {
      const imgs = Array.isArray(x.imagens) ? x.imagens.map((p) => urlImagemSegura('', p)).filter(Boolean) : [];
      return {
        id: String(x.id || `fmt-${x.numero || ''}`),
        numero: Number(x.numero) || 0,
        nome: String(x.nome || x.id || ''),
        apelidos: Array.isArray(x.apelidos) ? x.apelidos : [],
        quando_usar: String(x.quando_usar || ''),
        funil: String(x.funil || ''),
        nivel_schwartz: String(x.nivel_schwartz || ''),
        voz: String(x.voz || ''),
        skill: String(x.skill || ''),
        status: String(x.status || ''),
        capaUrl: imgs[0] || '',
        imagensUrls: imgs,
      };
    });

    // 3. Estilos Visuais V1-V50
    const rawVisuais = lerJsonArquivo(path.join(efDir, 'ESTILOS-VISUAIS-V1-V50.json'), []);
    const visuaisCat = (Array.isArray(rawVisuais) ? rawVisuais : []).map((x) => {
      const imgs = Array.isArray(x.imagens) ? x.imagens.map((p) => urlImagemSegura('', p)).filter(Boolean) : [];
      return {
        id: String(x.numero || ''),
        numero: String(x.numero || ''),
        nome: String(x.nome_pt || x.numero || ''),
        categoria: String(x.categoria || 'Outros'),
        o_que_e: String(x.o_que_e || ''),
        quando_usar: String(x.quando_usar_em_anuncio || ''),
        nichos_bons: Array.isArray(x.nichos_bons) ? x.nichos_bons : [],
        evitar_quando: String(x.evitar_quando || ''),
        combina_com: Array.isArray(x.combina_com) ? x.combina_com : [],
        regra_tela: String(x.regra_tela || ''),
        prompt_pt: String(x.prompt_pt || ''),
        capaUrl: imgs[0] || '',
        imagensUrls: imgs,
      };
    });

    // 4. Catálogo de Efeitos (391)
    const rawEfeitos = lerJsonArquivo(path.join(efDir, 'catalogo-de-efeitos.json'), []);
    const efeitos = (Array.isArray(rawEfeitos) ? rawEfeitos : []).map((x) => ({
      id: String(x.id || ''),
      nome: String(x.nome || x.id || ''),
      familia: String(x.familia || 'outros'),
      relacao: String(x.relacao || ''),
      gatilhos: Array.isArray(x.gatilhos) ? x.gatilhos : [],
      duracao_9x16_s: x.duracao_anuncio_9x16_s ?? null,
      limites_9x16: x.limites_9x16 || null,
      notas: x.notas || null,
    }));

    // 5. Biblioteca de Prompts de Vídeo (MIT, 512)
    const rawPrompts = lerJsonArquivo(path.join(baseDir, 'biblioteca-prompts-video', 'videos.json'), []);
    const prompts = (Array.isArray(rawPrompts) ? rawPrompts : []).map((x) => ({
      slug: String(x.slug || ''),
      author: String(x.author || ''),
      category: String(x.category || 'geral'),
      tech_tags: Array.isArray(x.tech_tags) ? x.tech_tags : [],
      prompt: String(x.prompt || ''),
    })).filter((x) => x.slug && x.prompt);

    // 6. Skills
    const skillsDir = path.join(baseDir, 'skills');
    const skills = [];
    if (fs.existsSync(skillsDir)) {
      let dirs = [];
      try { dirs = fs.readdirSync(skillsDir, { withFileTypes: true }); } catch {}
      for (const ent of dirs) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const arq = path.join(skillsDir, ent.name, 'SKILL.md');
        if (!fs.existsSync(arq)) continue;
        try {
          const txt = fs.readFileSync(arq, 'utf8');
          const { nome, descricao } = lerFrontmatterSkill(txt, ent.name);
          skills.push({ id: ent.name, nome, descricao });
        } catch {}
      }
      skills.sort((a, b) => a.id.localeCompare(b.id));
    }

    const conhecimento = contarArquivos(path.join(baseDir, 'conhecimento'));

    const dados = {
      baseDir,
      meusEstilos,
      formatos,
      visuais: visuaisCat,
      efeitos,
      prompts,
      skills,
      conhecimento,
      linhas: [...new Set(meusEstilos.map((x) => x.linha).filter(Boolean))].sort(),
      funis: [...new Set([...meusEstilos, ...formatos].map((x) => x.funil).filter(Boolean))].sort(),
      categoriasVisuais: [...new Set(visuaisCat.map((x) => x.categoria).filter(Boolean))].sort(),
      familiasEfeitos: [...new Set(efeitos.map((x) => x.familia).filter(Boolean))].sort(),
      categoriasPrompts: [...new Set(prompts.map((x) => x.category).filter(Boolean))].sort(),
    };
    cache = { dir: baseDir, dados };
    return dados;
  }

  function lerSkillTexto(id, limite = 12000) {
    const baseDir = pastaFabrica();
    if (!baseDir || !/^[a-z0-9-]+$/i.test(String(id || ''))) return null;
    const root = path.resolve(baseDir, 'skills');
    const target = path.resolve(root, id, 'SKILL.md');
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) return null;
    try {
      return fs.readFileSync(target, 'utf8').slice(0, limite);
    } catch {
      return null;
    }
  }

  function montarPromptFabrica(d, dados) {
    const briefing = d.briefing || d;
    const selecao = d.selecao || {};
    const ctxAnexos = d.anexosLoteId ? anexos.resumoParaPrompt(String(d.anexosLoteId)) : null;
    const tema = String(briefing.tema || ctxAnexos?.nomeCriativo || '').trim().slice(0, 1500);
    if (!tema) throw new Error('Informe o tema, oferta ou empreendimento (ou envie o book do imóvel).');
    const publico = String(briefing.publico || '').trim().slice(0, 400);
    const funil = String(briefing.funil || 'Topo').trim().slice(0, 80);
    const entrega = ['video', 'lote-ab', 'carrossel'].includes(briefing.entrega) ? briefing.entrega : 'video';
    const duracao = String(briefing.duracao || '30').trim();
    const zonaSegura = briefing.zonaSegura === 'feed45' ? 'feed45' : 'reels';
    const chamada = String(briefing.chamada || '').trim().slice(0, 220);
    const observacoes = String(briefing.observacoes || '').trim().slice(0, 1000);

    const meuEstilo = selecao.meuEstiloId ? dados?.meusEstilos.find((x) => x.id === selecao.meuEstiloId) : null;
    const formato = !meuEstilo && selecao.formatoId ? dados?.formatos.find((x) => x.id === selecao.formatoId) : null;
    const visual = selecao.visualId ? dados?.visuais.find((x) => x.id === selecao.visualId) : null;
    const efIds = Array.isArray(selecao.efeitosIds) ? selecao.efeitosIds.slice(0, 5) : [];
    const efeitosSel = efIds.map((id) => dados?.efeitos.find((e) => e.id === id)).filter(Boolean);
    const promptRef = selecao.promptSlug ? dados?.prompts.find((p) => p.slug === selecao.promptSlug) : null;
    const skillTxt = selecao.skillId ? lerSkillTexto(selecao.skillId, 2500) : null;
    const regrasCasa = dados ? resumirRegrasCasa(dados.baseDir) : '';

    const sons = (() => { try { return lerBiblioteca(); } catch { return []; } })();
    const musicasIds = sons.filter((s) => s.tipo === 'musica').slice(0, 25).map((s) => s.id);
    const efeitosSonorosIds = sons.filter((s) => s.tipo === 'efeito').slice(0, 30).map((s) => s.id);

    const blocoZona = zonaSegura === 'feed45'
      ? 'Feed 4:5 (tudo legível entre y 285 e y 1635; arte central 1:1 entre y 443 e y 1521)'
      : 'Reels 9:16 (tudo legível na faixa estrita y 420–1250; área abaixo coberta pelo app)';

    return [
      'Você é o diretor criativo da Fábrica de Criativos do imobOS Studio. Escreva em português do Brasil (pt-BR), direto, específico e pronto para produção.',
      'Não use ferramentas. Não invente números, provas, preços ou resultados sem fonte: marque qualquer dado não informado com [CONFIRMAR].',
      '',
      'BRIEFING:',
      `- Tema / Oferta / Empreendimento: ${tema}`,
      publico ? `- Público: ${publico}` : '',
      `- Estágio do funil: ${funil}`,
      `- Entrega: ${entrega === 'lote-ab' ? 'Lote A/B com 3 ganchos distintos (G1, G2, G3) e mesmo corpo' : entrega === 'carrossel' ? 'Carrossel para Instagram (6 a 8 slides)' : `Vídeo vertical 9:16 (${duracao}s)`}`,
      `- Zona segura: ${blocoZona}`,
      chamada ? `- CTA desejada: ${chamada}` : '- CTA: uma única ação clara compatível com o funil',
      observacoes ? `- Observações: ${observacoes}` : '',
      '',
      ctxAnexos?.textoConsolidado ? [
        'BOOK E DOCUMENTOS DO IMÓVEL ENVIADOS PELO USUÁRIO (base factual obrigatória — use estes dados reais e marque qualquer dado ausente com [CONFIRMAR]):',
        ctxAnexos.textoConsolidado,
        '',
      ].join('\n') : '',
      ctxAnexos?.imagens?.length ? [
        'IMAGENS REAIS DO IMÓVEL ENVIADAS (serão copiadas para materiais/ — indique nas linhas "Na tela:" quais arquivos usar em cada cena/slide):',
        ...ctxAnexos.imagens.map((im) => `- materiais/${im.nome} (${im.nomeOriginal})`),
        '',
      ].join('\n') : '',
      meuEstilo ? [
        `MODELO DA FÁBRICA SELECIONADO: #${meuEstilo.numero} · ${meuEstilo.nome} (${meuEstilo.linha})`,
        `O que é: ${meuEstilo.o_que_e}`,
        `Quando usar: ${meuEstilo.quando_usar}`,
        meuEstilo.prompt_pt ? `Receita base: ${meuEstilo.prompt_pt}` : '',
      ].join('\n') : '',
      formato ? [
        `FORMATO DO CATÁLOGO: #${formato.numero} · ${formato.nome}`,
        `Quando usar: ${formato.quando_usar}`,
      ].join('\n') : '',
      visual ? [
        `DIREÇÃO VISUAL: ${visual.numero} · ${visual.nome} (${visual.categoria})`,
        `Descrição: ${visual.o_que_e}`,
        visual.regra_tela ? `Regra de tela: ${visual.regra_tela}` : '',
        visual.prompt_pt ? `Base visual: ${visual.prompt_pt.slice(0, 700)}` : '',
      ].join('\n') : '',
      efeitosSel.length ? [
        'EFEITOS DE MOTION SELECIONADOS (use na linha correspondente da fala):',
        ...efeitosSel.map((e) => `- ${e.id} (${e.familia}): ${e.nome} — ${e.relacao}`),
      ].join('\n') : '',
      promptRef ? [
        `REFERÊNCIA DE ANIMAÇÃO (MIT · ${promptRef.slug}):`,
        promptRef.prompt.slice(0, 700),
      ].join('\n') : '',
      skillTxt ? [`SKILL SELECIONADA (${selecao.skillId}):`, skillTxt].join('\n') : '',
      regrasCasa ? ['REGRAS DA FÁBRICA (resumo):', regrasCasa].join('\n') : '',
      selecao.trilhaId ? `ÁUDIO/TRILHA ESCOLHIDA PELO USUÁRIO (use exatamente este ID): ${selecao.trilhaId}${selecao.trilhaNome ? ` (${selecao.trilhaNome})` : ''}` : '',
      musicasIds.length || efeitosSonorosIds.length ? [
        'ÁUDIOS DISPONÍVEIS NO SERVIDOR (/app/sons — recomende só IDs desta lista):',
        musicasIds.length ? `- Trilhas: ${musicasIds.join(', ')}` : '',
        efeitosSonorosIds.length ? `- Efeitos sonoros (SFX): ${efeitosSonorosIds.join(', ')}` : '',
      ].filter(Boolean).join('\n') : '',
      '',
      'FORMATO OBRIGATÓRIO DA RESPOSTA (texto simples, mantenha exatamente os cabeçalhos):',
      'TÍTULO: <título curto>',
      ...(entrega === 'lote-ab' ? [
        '',
        'GANCHOS_AB:',
        'G1: <pergunta ou dor concreta para os primeiros 3s>',
        'G2: <quebra de crença para os primeiros 3s>',
        'G3: <cena reconhecível ou contraste direto para os primeiros 3s>',
      ] : []),
      '',
      'ROTEIRO:',
      entrega === 'carrossel'
        ? '<SLIDE 1 (CAPA) ... SLIDE FINAL (CHAMADA) com frases curtas>'
        : '<blocos com tempo aproximado [0:00–0:03], fala natural e linha "Na tela:" indicando visual/efeito; respeite estímulo a cada 1,5–2,5s no início e 8–10s de CTA final>',
      '',
      'PLANO_DE_EFEITOS_E_SOM:',
      '<trilha escolhida + lista curta momento → efeito visual → SFX (máx. 12 SFX)>',
      '',
      'LEGENDA_INSTAGRAM:',
      '<legenda orgânica única, máx. 2.200 caracteres, com CTA clara e hashtags; SEM headline de anúncio>',
      '',
      'COPY_META_ADS:',
      '<Headline (até 40 caracteres) | Texto principal | Descrição | Botão sugerido>',
    ].filter((l) => l !== undefined).join('\n').replace(/\n{3,}/g, '\n\n');
  }

  async function rotas(req, res, rota, url, { json, lerCorpo }) {
    if (!rota.startsWith('/api/fabrica/')) return false;
    try {
      if (await anexos.rotas(req, res, rota, url, { json })) return true;
      if (rota === '/api/fabrica/resumo' && req.method === 'GET') {
        const dados = carregar();
        if (!dados) {
          json(res, 200, {
            ativo: false,
            contagens: { meusEstilos: 0, formatos: 0, visuais: 0, efeitos: 0, prompts: 0, skills: 0, conhecimento: 0 },
            linhas: [], funis: [], categoriasVisuais: [], familiasEfeitos: [], categoriasPrompts: [],
          });
          return true;
        }
        json(res, 200, {
          ativo: true,
          contagens: {
            meusEstilos: dados.meusEstilos.length,
            formatos: dados.formatos.length,
            visuais: dados.visuais.length,
            efeitos: dados.efeitos.length,
            prompts: dados.prompts.length,
            skills: dados.skills.length,
            conhecimento: dados.conhecimento,
          },
          linhas: dados.linhas,
          funis: dados.funis,
          categoriasVisuais: dados.categoriasVisuais,
          familiasEfeitos: dados.familiasEfeitos,
          categoriasPrompts: dados.categoriasPrompts,
        });
        return true;
      }

      if (rota === '/api/fabrica/catalogo' && req.method === 'GET') {
        const d = carregar();
        if (!d) {
          json(res, 200, { meusEstilos: [], formatos: [], skills: [] });
          return true;
        }
        json(res, 200, {
          meusEstilos: d.meusEstilos.map((x) => ({ id: x.id, numero: x.numero, nome: x.nome })),
          formatos: d.formatos.map((x) => ({ id: x.id, numero: x.numero, nome: x.nome })),
          skills: d.skills.map((x) => ({ id: x.id, nome: x.nome })),
        });
        return true;
      }

      const dados = carregar();
      if (rota.startsWith('/api/fabrica/img/') && req.method === 'GET') {
        if (!dados) { res.writeHead(404); res.end(); return true; }
        const rawRest = rota.slice('/api/fabrica/img/'.length);
        const rawSegs = rawRest.split('/');
        const segs = [];
        for (const raw of rawSegs) {
          if (!raw) { res.writeHead(404); res.end(); return true; }
          let dec;
          try { dec = decodeURIComponent(raw); } catch { res.writeHead(400); res.end(); return true; }
          if (!dec || dec === '.' || dec === '..' || dec.includes('/') || dec.includes('\\') || dec.includes('\0')) {
            res.writeHead(404); res.end(); return true;
          }
          segs.push(dec);
        }
        const ext = path.extname(segs[segs.length - 1]).toLowerCase();
        const mime = IMG_MIME[ext];
        if (!mime) { res.writeHead(404); res.end(); return true; }
        const root = path.resolve(dados.baseDir, 'efeitos-e-estilos');
        const target = path.resolve(root, ...segs);
        if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
          res.writeHead(404); res.end(); return true;
        }
        const buf = fs.readFileSync(target);
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'private, max-age=86400', 'Content-Length': buf.length });
        res.end(buf);
        return true;
      }

      const q = normTxt(url?.searchParams?.get('q') || '').trim();

      if (rota === '/api/fabrica/meus-estilos' && req.method === 'GET') {
        if (!dados) { json(res, 200, []); return true; }
        const linha = (url?.searchParams?.get('linha') || '').trim();
        const funil = normTxt(url?.searchParams?.get('funil') || '').trim();
        const itens = dados.meusEstilos.filter((x) => {
          if (linha && x.linha !== linha) return false;
          if (funil && !normTxt(x.funil).includes(funil)) return false;
          if (q && !normTxt(`${x.numero} ${x.nome} ${x.o_que_e} ${x.quando_usar} ${x.linha} ${x.apelidos.join(' ')} ${x.nichos_bons.join(' ')}`).includes(q)) return false;
          return true;
        });
        json(res, 200, itens);
        return true;
      }

      if (rota === '/api/fabrica/formatos' && req.method === 'GET') {
        if (!dados) { json(res, 200, []); return true; }
        const funil = normTxt(url?.searchParams?.get('funil') || '').trim();
        const itens = dados.formatos.filter((x) => {
          if (funil && !normTxt(x.funil).includes(funil)) return false;
          if (q && !normTxt(`${x.numero} ${x.nome} ${x.quando_usar} ${x.apelidos.join(' ')} ${x.skill}`).includes(q)) return false;
          return true;
        });
        json(res, 200, itens);
        return true;
      }

      if (rota === '/api/fabrica/visuais' && req.method === 'GET') {
        if (!dados) { json(res, 200, []); return true; }
        const cat = (url?.searchParams?.get('categoria') || '').trim();
        const itens = dados.visuais.filter((x) => {
          if (cat && x.categoria !== cat) return false;
          if (q && !normTxt(`${x.numero} ${x.nome} ${x.categoria} ${x.o_que_e} ${x.quando_usar} ${x.nichos_bons.join(' ')}`).includes(q)) return false;
          return true;
        });
        json(res, 200, itens);
        return true;
      }

      if (rota === '/api/fabrica/efeitos' && req.method === 'GET') {
        if (!dados) { json(res, 200, { total: 0, itens: [] }); return true; }
        const familia = (url?.searchParams?.get('familia') || '').trim();
        const limite = Math.max(10, Math.min(120, Number(url?.searchParams?.get('limite')) || 60));
        const filtrados = dados.efeitos.filter((x) => {
          if (familia && x.familia !== familia) return false;
          if (q && !normTxt(`${x.id} ${x.nome} ${x.familia} ${x.relacao} ${x.gatilhos.join(' ')}`).includes(q)) return false;
          return true;
        });
        json(res, 200, { total: filtrados.length, itens: filtrados.slice(0, limite) });
        return true;
      }

      if (rota === '/api/fabrica/prompts' && req.method === 'GET') {
        if (!dados) { json(res, 200, { total: 0, itens: [] }); return true; }
        const cat = (url?.searchParams?.get('categoria') || '').trim();
        const limite = Math.max(10, Math.min(100, Number(url?.searchParams?.get('limite')) || 40));
        const filtrados = dados.prompts.filter((x) => {
          if (cat && x.category !== cat) return false;
          if (q && !normTxt(`${x.slug} ${x.author} ${x.category} ${x.tech_tags.join(' ')} ${x.prompt}`).includes(q)) return false;
          return true;
        });
        json(res, 200, { total: filtrados.length, itens: filtrados.slice(0, limite) });
        return true;
      }

      if (rota === '/api/fabrica/skills' && req.method === 'GET') {
        if (!dados) { json(res, 200, []); return true; }
        const filtrados = dados.skills.filter((x) => !q || normTxt(`${x.id} ${x.nome} ${x.descricao}`).includes(q));
        json(res, 200, filtrados);
        return true;
      }

      const ms = rota.match(/^\/api\/fabrica\/skill\/([^/]+)$/);
      if (ms && req.method === 'GET') {
        if (!dados) { json(res, 404, { erro: 'Catálogo da Fábrica não montado.' }); return true; }
        let id = '';
        try { id = decodeURIComponent(ms[1]); } catch { json(res, 400, { erro: 'Skill inválida.' }); return true; }
        const conteudo = lerSkillTexto(id, 12000);
        if (conteudo === null) { json(res, 404, { erro: 'Skill não encontrada.' }); return true; }
        json(res, 200, { id, conteudo });
        return true;
      }

      if (rota === '/api/fabrica/gerar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 120_000)) || '{}');
        const prompt = montarPromptFabrica(d, dados);
        const texto = await perguntarClaude(prompt, {
          modelo: String(d.modeloIA || d.modelo || ''),
          chave: 'fabrica',
          etapas: { pensando: 'Aplicando receita da Fábrica…', escrevendo: 'Escrevendo roteiro, plano de som e copy…' },
        });
        const secoes = extrairSecoes(texto);
        log(`[fabrica] roteiro gerado (${String(d.briefing?.entrega || d.entrega || 'video')})`);
        json(res, 200, { texto, secoes });
        return true;
      }

      if (rota === '/api/fabrica/produzir' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 200_000)) || '{}');
        const secoesIn = d.secoes || extrairSecoes(d.textoGerado || '');
        const roteiroBase = String(d.roteiro || secoesIn.roteiro || '').trim();
        if (!roteiroBase) { json(res, 400, { erro: 'O roteiro está vazio. Gere ou escreva antes de enviar para a fila.' }); return true; }
        const entrega = ['video', 'lote-ab', 'carrossel'].includes(d.entrega) ? d.entrega : 'video';
        const tituloBase = String(d.titulo || secoesIn.titulo || d.briefing?.tema || 'Criativo Fábrica').trim().slice(0, 72);
        const legendaInstagram = String(d.legendaInstagram ?? secoesIn.legendaInstagram ?? '').trim();
        const copyMetaAds = String(d.copyMetaAds ?? secoesIn.copyMetaAds ?? '').trim();
        const planoEfeitos = String(d.planoEfeitos ?? secoesIn.planoEfeitos ?? '').trim();
        const selecao = d.selecao || {};
        const briefing = d.briefing || {};
        const iniciar = d.iniciar !== false;
        const modeloIA = String(d.modeloIA || '');
        const anexosLoteId = String(d.anexosLoteId || '').trim();

        const { ESTILO_PADRAO } = await visuais();
        const variacoes = entrega === 'lote-ab'
          ? (() => {
            const g = extrairGanchos(d.ganchosAb ?? secoesIn.ganchosAb);
            if (g.length) return g.map((x) => ({ sufixo: x.codigo.toLowerCase(), rotulo: x.codigo, gancho: x.texto }));
            return [
              { sufixo: 'g1', rotulo: 'G1', gancho: '' },
              { sufixo: 'g2', rotulo: 'G2', gancho: '' },
              { sufixo: 'g3', rotulo: 'G3', gancho: '' },
            ];
          })()
          : [{ sufixo: '', rotulo: '', gancho: '' }];

        const destino = entrega === 'carrossel' ? 'carrossel' : 'animado';
        const criados = [];
        for (const [idx, v] of variacoes.entries()) {
          const titulo = v.rotulo ? `${tituloBase} [${v.rotulo}]` : tituloBase;
          const baseSlug = (slug(tituloBase) || 'fabrica').slice(0, 32).replace(/-+$/, '');
          const id = `${baseSlug}${v.sufixo ? '-' + v.sufixo : ''}-${(Date.now() + idx).toString(36).slice(-5)}`;
          const pasta = pastaDoProjeto(id);
          await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
          const roteiroFinal = v.gancho ? substituirGanchoNoRoteiro(roteiroBase, v.gancho) : roteiroBase;
          const fabricaMeta = {
            origem: 'fabrica-de-criativos',
            entrega,
            variacao: v.rotulo || null,
            funil: String(briefing.funil || 'Topo'),
            zonaSegura: briefing.zonaSegura === 'feed45' ? 'feed45' : 'reels',
            meuEstiloId: selecao.meuEstiloId || null,
            meuEstiloNome: selecao.meuEstiloNome || null,
            formatoId: selecao.formatoId || null,
            formatoNome: selecao.formatoNome || null,
            visualId: selecao.visualId || null,
            visualNome: selecao.visualNome || null,
            efeitosIds: Array.isArray(selecao.efeitosIds) ? selecao.efeitosIds.slice(0, 5) : [],
            trilhaId: selecao.trilhaId || null,
            trilhaNome: selecao.trilhaNome || null,
            promptSlug: selecao.promptSlug || null,
            skillId: selecao.skillId || null,
          };
          const pedido = {
            titulo,
            id,
            formato: destino,
            orientacao: 'vertical',
            roteiro: roteiroFinal,
            musica: null,
            plataformas: ['instagram'],
            ...(destino === 'carrossel' ? {
              tipo: 'carrossel',
              formatoPost: 'feed',
              visual: 'volktra',
              slides: 'auto',
              fonteTitulo: null,
              perfil: '',
              chamadaFinal: String(briefing.chamada || '').slice(0, 120),
              materiais: [],
            } : {
              estilo: ESTILO_PADRAO,
              visual: 'volktra',
              materiais: [],
            }),
            fabrica: fabricaMeta,
            videos: [],
            narracao: null,
            status: 'aguardando',
            criadoEm: new Date().toISOString(),
          };
          const briefCompleto = {
            criadoEm: pedido.criadoEm,
            titulo,
            variacao: v.rotulo || null,
            gancho: v.gancho || null,
            briefing,
            selecao,
            planoEfeitos,
            legendaInstagram,
            copyMetaAds,
          };
          let resAn = null;
          if (anexosLoteId) {
            resAn = await anexos.aplicarAoProjeto(anexosLoteId, pasta, pedido, { tituloFinal: tituloBase });
            if (resAn) {
              fabricaMeta.bookImagens = resAn.imagensCopiadas;
              fabricaMeta.temBookTexto = resAn.temTextoBook;
              fabricaMeta.documentos = resAn.documentos;
              fabricaMeta.driveCriativo = resAn.driveCriativo;
              pedido.fabrica.driveCriativo = resAn.driveCriativo;
              pedido.temBookTexto = resAn.temTextoBook;
              briefCompleto.bookImagens = resAn.imagensCopiadas;
              briefCompleto.documentos = resAn.documentos;
              briefCompleto.driveCriativo = resAn.driveCriativo;
            }
          }
          await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
          await fsp.writeFile(path.join(pasta, 'roteiro.txt'), roteiroFinal, 'utf8');
          await fsp.writeFile(path.join(pasta, 'fabrica-brief.json'), JSON.stringify(briefCompleto, null, 1), 'utf8');

          let edicao = null;
          if (iniciar) {
            try { edicao = editor.iniciar(id, '', modeloIA); }
            catch (e) { edicao = { status: 'erro', erro: e.message }; }
          }
          criados.push({ id, titulo, pasta: `video-${id}`, destino, edicao, driveCriativo: resAn?.driveCriativo || null });
        }
        log(`[fabrica] ${criados.length} projeto(s) criados (${entrega})`);
        json(res, 201, { criados });
        return true;
      }

      return false;
    } catch (e) {
      json(res, 400, { erro: e.message });
      return true;
    }
  }

  function resumoReceita(selecao = {}) {
    const dados = carregar();
    if (!dados || !selecao || typeof selecao !== 'object') return '';
    const partes = [];
    if (selecao.meuEstiloId) {
      const m = dados.meusEstilos.find((x) => x.id === selecao.meuEstiloId);
      if (m) partes.push(`Estilo: ${m.nome} — ${String(m.o_que_e || '').slice(0, 160)}`);
    }
    if (selecao.formatoId) {
      const f = dados.formatos.find((x) => x.id === selecao.formatoId);
      if (f) partes.push(`Formato: ${f.nome} — ${String(f.quando_usar || '').slice(0, 160)}`);
    }
    if (selecao.visualId) {
      const v = dados.visuais.find((x) => x.id === selecao.visualId);
      if (v) partes.push(`Visual: ${v.nome} (${v.categoria || ''}) — ${String(v.o_que_e || '').slice(0, 140)}`);
    }
    if (selecao.skillId) {
      const s = dados.skills.find((x) => x.id === selecao.skillId);
      if (s) partes.push(`Skill: ${s.nome} — ${String(s.descricao || '').slice(0, 180)}`);
    }
    return partes.join('\n').slice(0, 800);
  }

  return {
    rotas,
    carregar,
    resumoReceita,
    montarPromptFabrica,
    aplicarAnexosAoProjeto: (...a) => anexos.aplicarAoProjeto(...a),
    anexos,
  };
}
