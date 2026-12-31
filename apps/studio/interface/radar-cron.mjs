// =====================================================================================
// imobOS Studio — Radar de Alto Engajamento & Cron Job Automático (v1)
// Monitora referências públicas (YouTube Atom feed oficial, busca de outliers YouTube
// quando houver chave, links públicos YouTube/Instagram via yt-dlp --skip-download e
// pautas próprias), filtra por engajamento e alinhamento com o perfil da marca, recria
// roteiro + legenda 100% autorais em pt-BR e enfileira na produção do Studio.
// =====================================================================================
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_APP } from './janela.mjs';
import { validarLegendaInstagram } from './instagram.mjs';
import { criarCofre } from './youtube/cofre.mjs';

const TIPOS_FONTE = new Set(['youtube-canal', 'youtube-busca', 'instagram-perfil', 'link-publico', 'pauta']);
const MAX_HISTORICO = 60;
const MAX_USADOS = 250;

export const CONFIG_RADAR_PADRAO = {
  ativo: false,
  modoPublicacao: 'aprovacao', // 'aprovacao' | 'piloto-automatico'
  formato: 'alternar', // 'video' | 'carrossel' | 'alternar'
  diasSemana: [1, 2, 3, 4, 5],
  horarios: ['08:30', '16:30'],
  maxPorDia: 2,
  minViews: 50000,
  minOutlier: 0, // 0 = desativado; >0 filtra ratio views/inscritos na busca YouTube
  palavrasChavePerfil: '',
  nicho: 'Mercado imobiliário e vendas de alto padrão',
  publico: 'Compradores, investidores e proprietários',
  tom: 'Direto, confiante, consultivo e humano',
  chamada: 'Comente QUERO para receber os detalhes no Direct',
  receitaFabrica: { meuEstiloId: '', formatoId: '', visualId: '', skillId: '', trilhaId: '' },
  fontes: [],
  youtubeUploadAutomatico: false,
  modeloIA: '',
};

function lerJsonSeguro(arq, padrao) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return padrao; }
}

function gravarJsonAtomico(arq, valor) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(valor, null, 2), 'utf8');
  fs.renameSync(tmp, arq);
}

function decodificarXml(txt) {
  return String(txt || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

export function parseAtomYouTube(xml, { fallbackCanal = '' } = {}) {
  const txt = String(xml || '');
  const feedAuthor = decodificarXml((txt.match(/<author>\s*<name>([\s\S]*?)<\/name>/i) || [])[1] || fallbackCanal);
  const out = [];
  const entries = txt.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  for (const e of entries) {
    const idRaw = decodificarXml((e.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/i) || [])[1] || '');
    const titulo = decodificarXml((e.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const hrefMatch = e.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i)
      || e.match(/<link[^>]+href=["']([^"']+)["']/i);
    const link = hrefMatch ? decodificarXml(hrefMatch[1]) : (idRaw ? `https://www.youtube.com/watch?v=${idRaw}` : '');
    const canal = decodificarXml((e.match(/<author>\s*<name>([\s\S]*?)<\/name>/i) || [])[1] || feedAuthor);
    const publicadoEm = decodificarXml((e.match(/<published>([\s\S]*?)<\/published>/i) || [])[1] || '');
    const desc = decodificarXml((e.match(/<media:description>([\s\S]*?)<\/media:description>/i) || [])[1] || '').slice(0, 500);
    const viewsMatch = e.match(/<media:statistics[^>]+views=["'](\d+)["']/i);
    const likesMatch = e.match(/<media:starRating[^>]+count=["'](\d+)["']/i);
    const views = viewsMatch ? Number(viewsMatch[1]) : 0;
    const likes = likesMatch ? Number(likesMatch[1]) : null;
    if (!titulo || !link) continue;
    out.push({
      refKey: idRaw ? `yt:${idRaw}` : `url:${link}`,
      plataforma: 'YouTube',
      titulo,
      canal,
      link,
      publicadoEm,
      descricao: desc,
      views: Number.isFinite(views) ? views : 0,
      likes: likes !== null && Number.isFinite(likes) ? likes : null,
      outlier: null,
    });
  }
  return out;
}

function normalizarTexto(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function pontuarReferencia(ref, { minViews = 0, minOutlier = 0, palavrasChavePerfil = '' } = {}) {
  const views = Number(ref?.views || 0);
  const outlier = ref?.outlier !== null && ref?.outlier !== undefined ? Number(ref.outlier) : null;
  const likes = ref?.likes !== null && ref?.likes !== undefined ? Number(ref.likes) : 0;
  const keywords = String(palavrasChavePerfil || '')
    .split(',')
    .map((k) => normalizarTexto(k.trim()))
    .filter((k) => k.length >= 2);

  const textoAlvo = normalizarTexto(`${ref?.titulo || ''} ${ref?.descricao || ''} ${ref?.canal || ''}`);
  const matches = keywords.filter((kw) => textoAlvo.includes(kw));
  const perfilOk = ref?.plataforma === 'Pauta' || keywords.length === 0 || matches.length > 0;
  const viewsOk = ref?.plataforma === 'Pauta' || ref?.views === null || minViews <= 0 || views >= minViews;
  const outlierOk = ref?.plataforma === 'Pauta' || minOutlier <= 0 || outlier === null || outlier >= minOutlier;

  const bonusEngaj = Math.log10(Math.max(10, views)) * 18
    + (outlier ? Math.min(80, outlier * 12) : 0)
    + (views > 0 && likes > 0 ? Math.min(25, (likes / views) * 250) : 0);
  const bonusPerfil = matches.length * 30;
  const score = Math.round((bonusEngaj + bonusPerfil + (ref?.plataforma === 'Pauta' ? 5 : 0)) * 10) / 10;
  return {
    ...ref,
    matchesPerfil: matches,
    perfilOk,
    viewsOk,
    outlierOk,
    elegivel: perfilOk && viewsOk && outlierOk,
    scoreEngajamento: score,
  };
}

function extrairSecaoBloco(texto, nomes) {
  const src = String(texto || '');
  const alt = nomes.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(?:^|\\n)\\s*(?:#{1,3}\\s*|\\*\\*\\s*)?(?:${alt})(?:\\s*\\*\\*)?\\s*[:\\-–]?\\s*\\n?([\\s\\S]*?)(?=\\n\\s*(?:#{1,3}\\s*|\\*\\*\\s*)(?:T[IÍ]TULO|ROTEIRO|LEGENDA(?:\\s+INSTAGRAM)?|PLANO(?:\\s+VISUAL)?)|$)`, 'i');
  const m = src.match(re);
  return m ? m[1].trim() : '';
}

export function extrairSecoesRadar(texto, fallbackTitulo = 'Conteúdo Radar') {
  const titulo = (extrairSecaoBloco(texto, ['TÍTULO', 'TITULO']) || fallbackTitulo).split('\n')[0].replace(/^["'*#-\s]+|["'*]+$/g, '').trim().slice(0, 72) || fallbackTitulo;
  const roteiro = extrairSecaoBloco(texto, ['ROTEIRO']) || String(texto || '').trim();
  const legendaInstagram = extrairSecaoBloco(texto, ['LEGENDA INSTAGRAM', 'LEGENDA']).slice(0, 2150);
  const planoVisual = extrairSecaoBloco(texto, ['PLANO VISUAL', 'VISUAL']);
  return { titulo, roteiro, legendaInstagram, planoVisual };
}

function partesBrt(dateObj = new Date()) {
  const fmtData = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false });
  const data = fmtData.format(dateObj);
  const horaTxt = fmtHora.format(dateObj);
  const [hStr, mStr] = horaTxt.split(':');
  const hora = Number(hStr || 0);
  const minuto = Number(mStr || 0);
  const diaUtc = new Date(`${data}T12:00:00Z`).getUTCDay();
  return { data, horaTxt, hora, minuto, minutosDia: hora * 60 + minuto, diaSemana: diaUtc };
}

function parseHorarioMin(hhmm) {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function normalizarFontes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 30)) {
    const tipo = String(item?.tipo || '').trim();
    const valor = String(item?.valor || '').trim().slice(0, 400);
    if (!TIPOS_FONTE.has(tipo) || !valor) continue;
    const id = String(item?.id || `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
    out.push({
      id,
      tipo,
      valor,
      rotulo: String(item?.rotulo || valor).trim().slice(0, 90),
      ativo: item?.ativo !== false,
    });
  }
  return out;
}

export function criarRadarCron({
  pastaDados = path.join(PASTA_APP, 'radar'),
  pastaDoProjeto,
  editor,
  perguntarIA,
  infoLink = null,
  buscarYouTubeIdeias = null,
  obterContextoFabrica = () => '',
  visuais = async () => ({ ESTILO_PADRAO: 'volktra' }),
  slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
  fetchImpl = globalThis.fetch,
  cofreMeta = null,
  agora = () => new Date(),
  log = () => {},
} = {}) {
  const arqConfig = path.join(pastaDados, 'config.json');
  const arqHist = path.join(pastaDados, 'historico.json');
  const metaVault = cofreMeta || criarCofre({
    arquivo: path.join(pastaDados, 'meta-cofre.dat'),
    area: 'Radar Meta',
    entropia: 'imobOS-Studio-Radar-Meta-v1',
  });
  let rodando = false;
  let timer = null;
  let ultimoStatusTexto = '';

  async function lerCredenciaisMeta() {
    try {
      const d = await metaVault.ler('credenciais');
      const metaToken = String(d?.metaToken || '').trim();
      const igBusinessId = String(d?.igBusinessId || '').trim();
      return {
        metaToken,
        igBusinessId,
        conectado: Boolean(metaToken && igBusinessId),
        igBusinessIdMascara: igBusinessId ? `…${igBusinessId.slice(-4)}` : '',
      };
    } catch {
      return { metaToken: '', igBusinessId: '', conectado: false, igBusinessIdMascara: '' };
    }
  }

  async function coletarInstagramBusinessDiscovery(handleRaw, creds) {
    const cleanHandle = String(handleRaw || '').trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
    if (!cleanHandle) return [];
    const fields = `business_discovery.username(${cleanHandle}){username,followers_count,media.limit(10){id,caption,like_count,comments_count,media_type,permalink,timestamp}}`;
    const url = `https://graph.facebook.com/v22.0/${encodeURIComponent(creds.igBusinessId)}?fields=${encodeURIComponent(fields)}`;
    const r = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${creds.metaToken}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const det = String(d?.error?.message || `HTTP ${r.status}`).replace(/EAA[0-9A-Za-z_-]+/g, '[redacted]').slice(0, 140);
      throw new Error(`Business Discovery falhou para @${cleanHandle}: ${det}`);
    }
    const bd = d?.business_discovery || {};
    const followers = Number(bd.followers_count || 0);
    const items = Array.isArray(bd?.media?.data) ? bd.media.data : [];
    return items.map((m) => {
      const likes = Number(m.like_count || 0);
      const comments = Number(m.comments_count || 0);
      const caption = String(m.caption || '').trim();
      const titulo = caption.split('\n')[0].trim().slice(0, 90) || `Post @${bd.username || cleanHandle}`;
      return {
        refKey: `ig:${String(m.id || '')}`,
        plataforma: 'Instagram',
        titulo,
        canal: `@${bd.username || cleanHandle}`,
        link: String(m.permalink || ''),
        publicadoEm: String(m.timestamp || ''),
        descricao: caption.slice(0, 400),
        views: likes + comments * 5,
        likes: Number.isFinite(likes) ? likes : null,
        outlier: followers > 0 ? Number(((likes / followers) * 100).toFixed(2)) : null,
      };
    }).filter((x) => x.refKey !== 'ig:');
  }

  function lerConfig() {
    const raw = lerJsonSeguro(arqConfig, {});
    const dias = Array.isArray(raw?.diasSemana)
      ? [...new Set(raw.diasSemana.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
      : CONFIG_RADAR_PADRAO.diasSemana;
    const horarios = Array.isArray(raw?.horarios)
      ? [...new Set(raw.horarios.map((h) => String(h || '').trim()).filter((h) => parseHorarioMin(h) !== null))].sort()
      : CONFIG_RADAR_PADRAO.horarios;
    return {
      ...CONFIG_RADAR_PADRAO,
      ...(raw && typeof raw === 'object' ? raw : {}),
      ativo: Boolean(raw?.ativo),
      modoPublicacao: ['aprovacao', 'piloto-automatico'].includes(raw?.modoPublicacao) ? raw.modoPublicacao : 'aprovacao',
      formato: ['video', 'carrossel', 'alternar'].includes(raw?.formato) ? raw.formato : 'alternar',
      diasSemana: dias.length ? dias : CONFIG_RADAR_PADRAO.diasSemana,
      horarios: horarios.length ? horarios : CONFIG_RADAR_PADRAO.horarios,
      maxPorDia: Math.max(1, Math.min(6, Number(raw?.maxPorDia) || 2)),
      minViews: Math.max(0, Math.min(100_000_000, Number(raw?.minViews ?? CONFIG_RADAR_PADRAO.minViews) || 0)),
      minOutlier: Math.max(0, Math.min(1000, Number(raw?.minOutlier || 0) || 0)),
      receitaFabrica: { ...CONFIG_RADAR_PADRAO.receitaFabrica, ...(raw?.receitaFabrica || {}) },
      fontes: normalizarFontes(raw?.fontes),
      youtubeUploadAutomatico: Boolean(raw?.youtubeUploadAutomatico),
    };
  }

  function gravarConfig(cfg) { gravarJsonAtomico(arqConfig, cfg); return cfg; }

  function lerHistorico() {
    const raw = lerJsonSeguro(arqHist, {});
    return {
      execucoes: Array.isArray(raw?.execucoes) ? raw.execucoes : [],
      usados: Array.isArray(raw?.usados) ? raw.usados : [],
      slotsExecutados: raw?.slotsExecutados && typeof raw.slotsExecutados === 'object' ? raw.slotsExecutados : {},
      ultimoTipo: raw?.ultimoTipo === 'carrossel' ? 'carrossel' : 'video',
    };
  }

  function gravarHistorico(h) {
    const limpo = {
      execucoes: (h.execucoes || []).slice(-MAX_HISTORICO),
      usados: (h.usados || []).slice(-MAX_USADOS),
      slotsExecutados: Object.fromEntries(Object.entries(h.slotsExecutados || {}).slice(-60)),
      ultimoTipo: h.ultimoTipo === 'carrossel' ? 'carrossel' : 'video',
    };
    gravarJsonAtomico(arqHist, limpo);
    return limpo;
  }

  async function resolverChannelIdYouTube(valor) {
    const v = String(valor || '').trim();
    if (/^UC[A-Za-z0-9_-]{20,}$/.test(v)) return v;
    const mDirect = v.match(/\/channel\/(UC[A-Za-z0-9_-]{20,})/);
    if (mDirect) return mDirect[1];
    let url = v;
    if (/^@[A-Za-z0-9._-]+$/.test(v)) url = `https://www.youtube.com/${v}`;
    else if (!/^https?:\/\//i.test(v)) return null;
    if (!/^https?:\/\/(www\.)?youtube\.com\//i.test(url)) return null;
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(12_000), headers: { 'User-Agent': 'Mozilla/5.0 imobOS-Studio-Radar/1.0' } });
    if (!r.ok) return null;
    const html = await r.text();
    const m = html.match(/"channelId":"(UC[A-Za-z0-9_-]{20,})"/)
      || html.match(/"externalId":"(UC[A-Za-z0-9_-]{20,})"/)
      || html.match(/channel_id=(UC[A-Za-z0-9_-]{20,})/);
    return m ? m[1] : null;
  }

  async function coletarReferencias(cfg, { fonteId = '' } = {}) {
    const candidatas = [];
    const avisos = [];
    const fontes = cfg.fontes.filter((f) => f.ativo && (!fonteId || f.id === fonteId));

    for (const f of fontes) {
      try {
        if (f.tipo === 'pauta') {
          candidatas.push({
            refKey: `pauta:${f.id}`,
            plataforma: 'Pauta',
            titulo: f.rotulo || f.valor,
            canal: 'Marca própria',
            link: '',
            publicadoEm: new Date().toISOString(),
            descricao: f.valor,
            views: null,
            likes: null,
            outlier: null,
            fonteId: f.id,
          });
        } else if (f.tipo === 'youtube-canal') {
          const cid = await resolverChannelIdYouTube(f.valor);
          if (!cid) {
            avisos.push(`Não consegui resolver o canal YouTube "${f.rotulo}". Use o ID UC... ou link completo do canal.`);
            continue;
          }
          const r = await fetchImpl(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}`, {
            signal: AbortSignal.timeout(12_000),
          });
          if (!r.ok) { avisos.push(`Feed do canal "${f.rotulo}" respondeu HTTP ${r.status}.`); continue; }
          const items = parseAtomYouTube(await r.text(), { fallbackCanal: f.rotulo });
          for (const it of items.slice(0, 10)) candidatas.push({ ...it, fonteId: f.id });
        } else if (f.tipo === 'youtube-busca') {
          if (!buscarYouTubeIdeias) {
            avisos.push(`Busca YouTube ("${f.rotulo}") indisponível sem API key configurada na aba YouTube.`);
            continue;
          }
          const res = await buscarYouTubeIdeias({ q: f.valor, formato: 'shorts', periodo: '30', ordem: 'viewCount' });
          for (const it of (res?.itens || []).slice(0, 15)) {
            candidatas.push({
              refKey: `yt:${it.id}`,
              plataforma: 'YouTube',
              titulo: it.titulo || '',
              canal: it.canal || '',
              link: it.id ? `https://www.youtube.com/watch?v=${it.id}` : '',
              publicadoEm: it.publicadoEm || '',
              descricao: String(it.descricao || '').slice(0, 400),
              views: Number(it.views || 0),
              likes: it.likes ?? null,
              outlier: it.outlier ?? null,
              fonteId: f.id,
            });
          }
        } else if (f.tipo === 'instagram-perfil') {
          const creds = await lerCredenciaisMeta();
          if (!creds.conectado) {
            avisos.push(`Configure Token Meta + IG Business ID em Radar & Cron para monitorar @${String(f.valor || '').replace(/^@+/, '')} via Business Discovery.`);
            continue;
          }
          const items = await coletarInstagramBusinessDiscovery(f.valor, creds);
          for (const it of items) candidatas.push({ ...it, fonteId: f.id });
        } else if (f.tipo === 'link-publico') {
          if (!infoLink) { avisos.push(`Leitura de link ("${f.rotulo}") indisponível neste ambiente.`); continue; }
          const info = await infoLink(f.valor);
          candidatas.push({
            refKey: `url:${info.link || f.valor}`,
            plataforma: info.plataforma || 'Link',
            titulo: info.titulo || f.rotulo,
            canal: info.canal || '',
            link: info.link || f.valor,
            publicadoEm: '',
            descricao: `Vídeo público (${info.plataforma || 'web'}) duração ${info.duracao || '?'}s`,
            views: null,
            likes: null,
            outlier: null,
            fonteId: f.id,
          });
        }
      } catch (e) {
        avisos.push(`Fonte "${f.rotulo}": ${e.message}`);
      }
    }

    const avaliadas = candidatas
      .map((ref) => pontuarReferencia(ref, cfg))
      .sort((a, b) => Number(b.elegivel) - Number(a.elegivel) || b.scoreEngajamento - a.scoreEngajamento);

    return { referencias: avaliadas, avisos };
  }

  function calcularFormatoProximo(cfg, hist) {
    if (cfg.formato === 'carrossel') return 'carrossel';
    if (cfg.formato === 'video') return 'video';
    return hist.ultimoTipo === 'video' ? 'carrossel' : 'video';
  }

  function contarExecucoesHoje(hist, dataBrt) {
    return (hist.execucoes || []).filter((ex) => ex.dataBrt === dataBrt && ex.status === 'criado').length;
  }

  function montarPromptRecriacao({ ref, cfg, formato, contextoFabrica }) {
    const tipoTxt = formato === 'carrossel' ? 'CARROSSEL de 6 a 8 slides curtos (4:5)' : 'REEL / SHORT vertical de 30 a 45 segundos (9:16)';
    return [
      `Você é um diretor criativo sênior da marca trabalhando em português do Brasil (pt-BR).`,
      `Crie uma peça 100% AUTORAL E INÉDITA inspirada apenas na estrutura de retenção e no gancho da referência abaixo — NUNCA copie frases, trechos ou identidade de terceiros.`,
      '',
      `REFERÊNCIA DE ALTO ENGAJAMENTO:`,
      `- Plataforma: ${ref.plataforma}`,
      `- Título/tema: ${ref.titulo}`,
      ref.canal ? `- Origem: ${ref.canal}` : '',
      ref.views ? `- Views: ${ref.views.toLocaleString('pt-BR')}${ref.outlier ? ` (outlier ${Number(ref.outlier).toFixed(1)}x)` : ''}` : '',
      ref.descricao ? `- Contexto: ${ref.descricao}` : '',
      '',
      `PERFIL DA MARCA:`,
      `- Formato: ${tipoTxt}`,
      `- Nicho: ${cfg.nicho}`,
      `- Público: ${cfg.publico}`,
      `- Tom de voz: ${cfg.tom}`,
      `- CTA final: ${cfg.chamada}`,
      contextoFabrica ? `- Receita da Fábrica de Criativos:\n${contextoFabrica}` : '',
      '',
      `REGRAS:`,
      `- Escreva em pt-BR natural e direto.`,
      `- Não use [CONFIRMAR], [CONFERIR] ou colchetes pendentes.`,
      `- A legenda do Instagram deve ser original, abaixo de 2000 caracteres, com gancho forte na 1ª linha, 1 CTA claro e até 5 hashtags estratégicas.`,
      '',
      `RESPONDA EXATAMENTE COM ESTES BLOCOS:`,
      `TÍTULO`,
      `(título curto de até 65 caracteres)`,
      ``,
      `ROTEIRO`,
      `(roteiro completo pronto para gravação/narração ou texto slide a slide)`,
      ``,
      `LEGENDA INSTAGRAM`,
      `(legenda pronta para publicação)`,
      ``,
      `PLANO VISUAL`,
      `(direção visual, ritmo de cortes, paleta e elementos na tela)`,
    ].filter(Boolean).join('\n');
  }

  async function executarCiclo({ origem = 'manual', slotKey = '', fonteId = '' } = {}) {
    if (rodando) return { ok: false, motivo: 'Já existe um ciclo do Radar em execução.' };
    const cfg = lerConfig();
    const hist = lerHistorico();
    const brt = partesBrt(agora());

    if (origem === 'cron' && contarExecucoesHoje(hist, brt.data) >= cfg.maxPorDia) {
      return { ok: false, motivo: `Limite diário (${cfg.maxPorDia}) já atingido hoje.` };
    }
    if (origem === 'cron' && editor?.resumoFila?.().rodando) {
      return { ok: false, motivo: 'Fila de renderização do Studio ocupada; aguardando próximo ciclo.' };
    }
    if (!cfg.fontes.some((f) => f.ativo)) {
      return { ok: false, motivo: 'Cadastre pelo menos uma fonte ativa no Radar antes de executar.' };
    }

    rodando = true;
    ultimoStatusTexto = 'Buscando referências de alto engajamento…';
    const execId = `rad-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      const { referencias, avisos } = await coletarReferencias(cfg, { fonteId });
      const usadosSet = new Set(hist.usados || []);
      const naoUsadas = referencias.filter((r) => !usadosSet.has(r.refKey));
      const elegiveis = naoUsadas.filter((r) => r.elegivel);
      // Prioriza referências que atendem ao corte de views + perfil; se nenhuma atingir, avisa claramente no modo cron
      const escolhida = elegiveis[0] || (origem === 'manual' ? naoUsadas[0] : null);
      if (!escolhida) {
        const msg = referencias.length === 0
          ? (avisos[0] || 'Nenhuma referência retornada pelas fontes.')
          : (naoUsadas.length === 0 ? 'Todas as referências atuais já foram recriadas.' : `Nenhuma referência nova atingiu o corte mínimo (${cfg.minViews.toLocaleString('pt-BR')} views) e as palavras do perfil.`);
        hist.execucoes.push({ id: execId, origem, slotKey, dataBrt: brt.data, criadoEm: agora().toISOString(), status: 'pulado', motivo: msg });
        if (slotKey) hist.slotsExecutados[slotKey] = agora().toISOString();
        gravarHistorico(hist);
        return { ok: false, motivo: msg, avisos };
      }

      const formato = calcularFormatoProximo(cfg, hist);
      ultimoStatusTexto = `Recriando "${escolhida.titulo.slice(0, 48)}"…`;
      const contextoFabrica = obterContextoFabrica(cfg.receitaFabrica || {}) || '';
      const prompt = montarPromptRecriacao({ ref: escolhida, cfg, formato, contextoFabrica });
      const textoIA = await perguntarIA(prompt, {
        modelo: cfg.modeloIA || '',
        chave: 'radar',
        etapas: { pensando: 'Analisando gancho de alto engajamento…', escrevendo: 'Criando roteiro e legenda autorais…' },
      });
      const sec = extrairSecoesRadar(textoIA, escolhida.titulo.slice(0, 65));
      const legCheck = validarLegendaInstagram(sec.legendaInstagram, { exigirUnica24h: false });
      const legendaFinal = legCheck.ok ? sec.legendaInstagram : `${sec.titulo}\n\n${cfg.chamada}`.trim();

      const { ESTILO_PADRAO } = await visuais();
      const baseSlug = (slug(sec.titulo) || 'radar').slice(0, 30).replace(/-+$/, '');
      const projId = `radar-${baseSlug}-${Date.now().toString(36).slice(-5)}`;
      const pasta = pastaDoProjeto(projId);
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const destino = formato === 'carrossel' ? 'carrossel' : 'animado';
      const pedido = {
        titulo: sec.titulo,
        id: projId,
        formato: destino,
        orientacao: 'vertical',
        roteiro: sec.roteiro,
        musica: null,
        plataformas: ['instagram', ...(destino !== 'carrossel' && cfg.youtubeUploadAutomatico ? ['youtube'] : [])],
        instagramAuto: true,
        ...(destino !== 'carrossel' && cfg.youtubeUploadAutomatico ? { youtubeAuto: true } : {}),
        ...(destino === 'carrossel' ? {
          tipo: 'carrossel',
          formatoPost: 'feed',
          visual: 'volktra',
          slides: 'auto',
          fonteTitulo: null,
          perfil: '',
          chamadaFinal: String(cfg.chamada || '').slice(0, 120),
          materiais: [],
        } : {
          estilo: ESTILO_PADRAO,
          visual: 'volktra',
          materiais: [],
        }),
        radar: {
          origem: 'radar-cron',
          execId,
          slotKey,
          modoPublicacao: cfg.modoPublicacao,
          refTitulo: escolhida.titulo,
          refPlataforma: escolhida.plataforma,
          refLink: escolhida.link,
          refViews: escolhida.views,
          refOutlier: escolhida.outlier,
        },
        videos: [],
        narracao: null,
        status: 'aguardando',
        criadoEm: agora().toISOString(),
      };
      const brief = {
        criadoEm: pedido.criadoEm,
        titulo: sec.titulo,
        origem: 'radar-cron',
        referencia: { titulo: escolhida.titulo, canal: escolhida.canal, plataforma: escolhida.plataforma, link: escolhida.link, views: escolhida.views },
        legendaInstagram: legendaFinal,
        planoEfeitos: sec.planoVisual,
      };
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      await fsp.writeFile(path.join(pasta, 'roteiro.txt'), sec.roteiro, 'utf8');
      await fsp.writeFile(path.join(pasta, 'fabrica-brief.json'), JSON.stringify(brief, null, 1), 'utf8');

      let edicaoStatus = 'aguardando';
      try {
        const resEd = editor?.iniciar?.(projId, '', cfg.modeloIA || '');
        edicaoStatus = resEd?.status || 'iniciado';
      } catch (e) {
        edicaoStatus = `erro: ${e.message}`;
      }

      const registro = {
        id: execId,
        origem,
        slotKey,
        dataBrt: brt.data,
        criadoEm: agora().toISOString(),
        status: 'criado',
        projetoId: projId,
        titulo: sec.titulo,
        formato,
        modoPublicacao: cfg.modoPublicacao,
        refTitulo: escolhida.titulo,
        refPlataforma: escolhida.plataforma,
        refViews: escolhida.views,
        refScore: escolhida.scoreEngajamento,
        edicaoStatus,
      };
      hist.execucoes.push(registro);
      if (escolhida.plataforma !== 'Pauta' || cfg.fontes.filter((f) => f.tipo === 'pauta').length > 1) {
        hist.usados.push(escolhida.refKey);
      }
      if (slotKey) hist.slotsExecutados[slotKey] = agora().toISOString();
      hist.ultimoTipo = formato;
      gravarHistorico(hist);
      log(`[radar] ${execId} criou ${projId} (${formato}) a partir de "${escolhida.titulo}"`);
      return { ok: true, registro, avisos };
    } catch (e) {
      const registro = {
        id: execId,
        origem,
        slotKey,
        dataBrt: brt.data,
        criadoEm: agora().toISOString(),
        status: 'erro',
        erro: String(e.message || 'erro').slice(0, 220),
      };
      hist.execucoes.push(registro);
      if (slotKey) hist.slotsExecutados[slotKey] = agora().toISOString();
      gravarHistorico(hist);
      log(`[radar] erro no ciclo ${execId}: ${e.message}`);
      return { ok: false, motivo: registro.erro };
    } finally {
      rodando = false;
      ultimoStatusTexto = '';
    }
  }

  function calcularProximaExecucao(cfg, refDate = agora()) {
    if (!cfg.ativo || !cfg.diasSemana.length || !cfg.horarios.length) return null;
    for (let d = 0; d < 8; d++) {
      const cand = new Date(refDate.getTime() + d * 86_400_000);
      const p = partesBrt(cand);
      if (!cfg.diasSemana.includes(p.diaSemana)) continue;
      for (const h of cfg.horarios) {
        const min = parseHorarioMin(h);
        if (min === null) continue;
        if (d === 0 && min <= p.minutosDia) continue;
        return `${p.data} ${h}`;
      }
    }
    return null;
  }

  async function tickAgendador() {
    if (rodando) return;
    const cfg = lerConfig();
    if (!cfg.ativo) return;
    const p = partesBrt(agora());
    if (!cfg.diasSemana.includes(p.diaSemana)) return;
    const hist = lerHistorico();
    for (const h of cfg.horarios) {
      const targetMin = parseHorarioMin(h);
      if (targetMin === null) continue;
      if (p.minutosDia >= targetMin && p.minutosDia <= targetMin + 2) {
        const slotKey = `${p.data} ${h}`;
        if (hist.slotsExecutados[slotKey]) continue;
        await executarCiclo({ origem: 'cron', slotKey });
        break;
      }
    }
  }

  function iniciarTimer() {
    if (timer) return;
    timer = setInterval(() => { tickAgendador().catch((e) => log(`[radar] tick falhou: ${e.message}`)); }, 60_000);
    if (typeof timer.unref === 'function') timer.unref();
    log('[radar] agendador ativo (checagem a cada 60s em America/Sao_Paulo)');
  }

  function pararTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function resumoOperacional() {
    const cfg = lerConfig();
    const hist = lerHistorico();
    const brt = partesBrt(agora());
    const ult = hist.execucoes.length ? hist.execucoes[hist.execucoes.length - 1] : null;
    return {
      ativo: cfg.ativo,
      rodando,
      modoPublicacao: cfg.modoPublicacao,
      formato: cfg.formato,
      horarios: cfg.horarios,
      diasSemana: cfg.diasSemana,
      maxPorDia: cfg.maxPorDia,
      minViews: cfg.minViews,
      fontesAtivas: cfg.fontes.filter((f) => f.ativo).length,
      criadosHoje: contarExecucoesHoje(hist, brt.data),
      proximaExecucao: calcularProximaExecucao(cfg),
      ultimaExecucao: ult ? {
        id: ult.id,
        status: ult.status,
        origem: ult.origem,
        titulo: ult.titulo || '',
        motivo: ult.motivo || ult.erro || '',
        criadoEm: ult.criadoEm,
      } : null,
    };
  }

  function atualizarConfig(d = {}) {
    const atual = lerConfig();
    const next = {
      ...atual,
      ...(d.ativo !== undefined ? { ativo: Boolean(d.ativo) } : {}),
      ...(d.modoPublicacao && ['aprovacao', 'piloto-automatico'].includes(d.modoPublicacao) ? { modoPublicacao: d.modoPublicacao } : {}),
      ...(d.formato && ['video', 'carrossel', 'alternar'].includes(d.formato) ? { formato: d.formato } : {}),
      ...(Array.isArray(d.diasSemana) ? { diasSemana: [...new Set(d.diasSemana.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort() } : {}),
      ...(Array.isArray(d.horarios) ? { horarios: [...new Set(d.horarios.map((h) => String(h || '').trim()).filter((h) => parseHorarioMin(h) !== null))].sort() } : {}),
      ...(d.maxPorDia !== undefined ? { maxPorDia: Math.max(1, Math.min(6, Number(d.maxPorDia) || 2)) } : {}),
      ...(d.minViews !== undefined ? { minViews: Math.max(0, Math.min(100_000_000, Number(d.minViews) || 0)) } : {}),
      ...(d.minOutlier !== undefined ? { minOutlier: Math.max(0, Math.min(1000, Number(d.minOutlier) || 0)) } : {}),
      ...(d.palavrasChavePerfil !== undefined ? { palavrasChavePerfil: String(d.palavrasChavePerfil || '').slice(0, 300) } : {}),
      ...(d.nicho !== undefined ? { nicho: String(d.nicho || '').trim().slice(0, 180) } : {}),
      ...(d.publico !== undefined ? { publico: String(d.publico || '').trim().slice(0, 180) } : {}),
      ...(d.tom !== undefined ? { tom: String(d.tom || '').trim().slice(0, 180) } : {}),
      ...(d.chamada !== undefined ? { chamada: String(d.chamada || '').trim().slice(0, 180) } : {}),
      ...(d.modeloIA !== undefined ? { modeloIA: String(d.modeloIA || '').trim().slice(0, 80) } : {}),
      ...(d.youtubeUploadAutomatico !== undefined ? { youtubeUploadAutomatico: Boolean(d.youtubeUploadAutomatico) } : {}),
      ...(d.receitaFabrica && typeof d.receitaFabrica === 'object' ? { receitaFabrica: { ...atual.receitaFabrica, ...d.receitaFabrica } } : {}),
      ...(Array.isArray(d.fontes) ? { fontes: normalizarFontes(d.fontes) } : {}),
    };
    if (!next.diasSemana.length) next.diasSemana = CONFIG_RADAR_PADRAO.diasSemana;
    if (!next.horarios.length) next.horarios = CONFIG_RADAR_PADRAO.horarios;
    return gravarConfig(next);
  }

  function adicionarFonte(fonte = {}) {
    const tipo = String(fonte.tipo || '').trim();
    const valor = String(fonte.valor || '').trim().slice(0, 400);
    if (!TIPOS_FONTE.has(tipo) || !valor) {
      throw new Error('Fonte inválida: informe tipo (youtube-canal, youtube-busca, instagram-perfil, link-publico ou pauta) e valor.');
    }
    const atual = lerConfig();
    const item = {
      id: `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      tipo,
      valor,
      rotulo: String(fonte.rotulo || valor).trim().slice(0, 90),
      ativo: fonte.ativo !== false,
    };
    const next = atualizarConfig({ fontes: [...atual.fontes, item] });
    return { fonte: item, config: next };
  }

  async function rotas(req, res, rota, url, { json, lerCorpo }) {
    if (!rota.startsWith('/api/radar/')) return false;
    const corpo = async () => JSON.parse((await lerCorpo(req, 120_000)) || '{}');
    try {
      if (rota === '/api/radar/status' && req.method === 'GET') {
        const cfg = lerConfig();
        const hist = lerHistorico();
        const brt = partesBrt(agora());
        const meta = await lerCredenciaisMeta();
        json(res, 200, {
          config: cfg,
          rodando,
          statusTexto: ultimoStatusTexto,
          hoje: brt.data,
          criadosHoje: contarExecucoesHoje(hist, brt.data),
          proximaExecucao: calcularProximaExecucao(cfg),
          metaBusinessDiscovery: { conectado: meta.conectado, igBusinessIdMascara: meta.igBusinessIdMascara },
          historico: [...hist.execucoes].reverse().slice(0, 30),
        }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/radar/config' && req.method === 'POST') {
        const d = await corpo();
        const next = atualizarConfig(d);
        json(res, 200, { ok: true, config: next, proximaExecucao: calcularProximaExecucao(next) });
        return true;
      }

      if (rota === '/api/radar/meta-credenciais' && req.method === 'POST') {
        const d = await corpo();
        const metaToken = String(d.metaToken || '').trim();
        const igBusinessId = String(d.igBusinessId || '').trim().replace(/\D+/g, '');
        if (!metaToken || !igBusinessId) {
          json(res, 400, { erro: 'Informe o Token Meta e o IG Business ID numérico.' });
          return true;
        }
        await metaVault.gravar('credenciais', { metaToken, igBusinessId });
        json(res, 200, { ok: true, conectado: true, igBusinessIdMascara: `…${igBusinessId.slice(-4)}` }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/radar/meta-credenciais' && req.method === 'DELETE') {
        await metaVault.apagar('credenciais').catch(() => {});
        json(res, 200, { ok: true, conectado: false });
        return true;
      }

      if (rota === '/api/radar/testar-fontes' && req.method === 'POST') {
        const d = await corpo();
        const cfg = lerConfig();
        const resColeta = await coletarReferencias(cfg, { fonteId: String(d.fonteId || '') });
        json(res, 200, {
          total: resColeta.referencias.length,
          elegiveis: resColeta.referencias.filter((r) => r.elegivel).length,
          referencias: resColeta.referencias.slice(0, 15),
          avisos: resColeta.avisos,
        });
        return true;
      }

      if (rota === '/api/radar/executar' && req.method === 'POST') {
        const d = await corpo();
        const out = await executarCiclo({ origem: 'manual', fonteId: String(d.fonteId || '') });
        json(res, out.ok ? 201 : 400, out);
        return true;
      }

      const md = rota.match(/^\/api\/radar\/historico\/([a-z0-9-]+)$/);
      if (md && req.method === 'DELETE') {
        const hist = lerHistorico();
        const antes = hist.execucoes.length;
        hist.execucoes = hist.execucoes.filter((x) => x.id !== md[1]);
        if (hist.execucoes.length === antes) { json(res, 404, { erro: 'Registro não encontrado.' }); return true; }
        gravarHistorico(hist);
        json(res, 200, { ok: true });
        return true;
      }

      return false;
    } catch (e) {
      json(res, 400, { erro: e.message });
      return true;
    }
  }

  return {
    rotas,
    executarCiclo,
    coletarReferencias,
    tickAgendador,
    iniciarTimer,
    pararTimer,
    resumoOperacional,
    atualizarConfig,
    adicionarFonte,
    lerConfig,
    gravarConfig,
    lerHistorico,
  };
}
