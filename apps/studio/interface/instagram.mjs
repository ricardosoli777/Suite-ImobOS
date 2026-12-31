// =====================================================================================
// imobOS Studio — PUBLICAÇÃO E AGENDAMENTO NO INSTAGRAM VIA ZERNIO (v1)
// Reutiliza o cofre AES-256-GCM do Studio (/data/app-data/instagram/cofre.dat).
// Mídia entregue ao Zernio via URLs HTTPS temporárias assinadas com HMAC-SHA256
// (/pub/zernio/<token>/<arquivo>), sem expor projetos privados nem credenciais.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { criarCofre } from './youtube/cofre.mjs';
import { PASTA_APP } from './janela.mjs';

const ZERNIO_API_BASE = 'https://zernio.com/api/v1';
const MAX_VIDEO_BYTES = 300 * 1024 * 1024; // 300 MB (Zernio / regra 23)
const MAX_LEGENDA = 2200;
const SLOT_TTL_MS = 29 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALLOWED_EXT_MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const VIDEO_EXTS = new Set(['.mp4', '.mov']);

const CONFIG_PADRAO = {
  contaPadraoId: '',
  contaPadraoUser: '',
  modo: 'aprovacao', // 'aprovacao' | 'piloto-automatico'
  diasSemana: [1, 2, 3, 4, 5], // 0=Dom..6=Sab
  horarios: ['10:00', '18:00'],
  timezone: 'America/Sao_Paulo',
  compartilharNoFeed: true,
  contasCache: [],
};

function lerJsonSeguro(arq, padrao) {
  try {
    return JSON.parse(fs.readFileSync(arq, 'utf8'));
  } catch {
    return padrao;
  }
}

function gravarJsonAtomico(arq, valor) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(valor, null, 2), 'utf8');
  fs.renameSync(tmp, arq);
}

function lerChaveMestraFallback() {
  const filePath = String(process.env.STUDIO_VAULT_KEY_FILE || '').trim();
  if (filePath && fs.existsSync(filePath)) {
    try {
      const c = fs.readFileSync(filePath, 'utf8').trim();
      if (c) return c;
    } catch {}
  }
  return String(process.env.STUDIO_VAULT_KEY || '').trim();
}

function normalizarLegendaHash(legenda) {
  const norm = String(legenda || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return crypto.createHash('sha256').update(norm).digest('hex');
}

export function validarLegendaInstagram(legenda, { fila = [], accountId = '', ignorarId = '', exigirUnica24h = true, agora = Date.now() } = {}) {
  const txt = String(legenda || '').trim();
  if (!txt) return { ok: false, erro: 'A legenda está vazia.', hash: '' };
  if (txt.length > MAX_LEGENDA) {
    return { ok: false, erro: `A legenda passou de ${MAX_LEGENDA} caracteres (${txt.length}).`, hash: '' };
  }
  if (/\[CONFIRMAR\]|\[CONFERIR\]/i.test(txt)) {
    return { ok: false, erro: 'A legenda ainda tem [CONFIRMAR] ou [CONFERIR]. Revise antes de publicar ou agendar.', hash: '' };
  }
  const hash = normalizarLegendaHash(txt);
  if (exigirUnica24h && accountId) {
    const limite = agora - DAY_MS;
    const duplicada = (Array.isArray(fila) ? fila : []).find((it) => {
      if (!it || it.id === ignorarId) return false;
      if (it.accountId !== accountId) return false;
      if (!['agendado', 'publicado'].includes(it.status)) return false;
      if (it.legendaHash !== hash) return false;
      const ref = Date.parse(it.atualizadoEm || it.criadoEm || '') || 0;
      return ref >= limite;
    });
    if (duplicada) {
      return { ok: false, erro: 'Legenda repetida nas últimas 24 h para esta conta (o Zernio recusa duplicatas). Altere o texto.', hash };
    }
  }
  return { ok: true, erro: null, hash };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function normalizarHorario(h) {
  const m = String(h || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${pad2(hh)}:${pad2(mm)}`;
}

function extrairHoraDeTexto(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 && valor <= 23) {
    return Math.floor(valor);
  }
  const s = String(valor || '').trim();
  const mIso = s.match(/T(\d{2}):(\d{2})/);
  if (mIso) {
    const h = Number(mIso[1]);
    return h >= 0 && h <= 23 ? h : null;
  }
  const mHm = s.match(/^(\d{1,2}):(\d{2})/);
  if (mHm) {
    const h = Number(mHm[1]);
    return h >= 0 && h <= 23 ? h : null;
  }
  return null;
}

export function classificarTurno(valor) {
  const h = extrairHoraDeTexto(valor);
  if (h === null) return 'manha';
  if (h < 12) return 'manha';
  if (h <= 18) return 'tarde';
  return 'noite';
}

export function descreverPeriodoHorario(valor) {
  const h = extrairHoraDeTexto(valor);
  const turno = classificarTurno(h);
  if (turno === 'manha') {
    const madrugada = h !== null && h < 5;
    return {
      turno,
      rotulo: madrugada ? 'Madrugada' : 'Manhã',
      faixa: madrugada ? '00:00–04:59' : '05:00–11:59',
    };
  }
  if (turno === 'tarde') {
    return { turno, rotulo: 'Tarde', faixa: '12:00–18:59' };
  }
  return { turno, rotulo: 'Noite', faixa: '19:00–23:59' };
}

function partesNaTimezone(dateObj, tz = 'America/Sao_Paulo') {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(dateObj);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const rawHour = get('hour');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: get('minute'),
  };
}

function parseSlotWallMs(slotStr) {
  const m = String(slotStr || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), 0, 0);
}

export function proximoHorarioLivre(config = {}, fila = [], agora = new Date(), { periodo = '' } = {}) {
  const tz = String(config.timezone || 'America/Sao_Paulo').trim() || 'America/Sao_Paulo';
  const dias = Array.isArray(config.diasSemana) && config.diasSemana.length
    ? [...new Set(config.diasSemana.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [1, 2, 3, 4, 5];
  const horariosBase = Array.isArray(config.horarios) && config.horarios.length
    ? [...new Set(config.horarios.map((h) => normalizarHorario(h)).filter(Boolean))].sort()
    : ['10:00', '18:00'];
  const periodoAlvo = ['manha', 'tarde', 'noite'].includes(periodo) ? periodo : '';
  const horarios = periodoAlvo
    ? horariosBase.filter((hm) => classificarTurno(hm) === periodoAlvo)
    : horariosBase;
  if (!horarios.length) return null;

  const ocupados = (Array.isArray(fila) ? fila : [])
    .filter((it) => ['rascunho', 'agendado'].includes(it.status) && it.agendadoPara)
    .map((it) => parseSlotWallMs(it.agendadoPara))
    .filter((ms) => Number.isFinite(ms));

  const minParts = partesNaTimezone(new Date(agora.getTime() + 10 * 60 * 1000), tz);
  const minWallMs = Date.UTC(minParts.year, minParts.month - 1, minParts.day, minParts.hour, minParts.minute, 0, 0);
  const baseNow = partesNaTimezone(agora, tz);

  for (let diaOffset = 0; diaOffset < 60; diaOffset++) {
    const diaRef = new Date(Date.UTC(baseNow.year, baseNow.month - 1, baseNow.day + diaOffset, 12, 0, 0));
    const y = diaRef.getUTCFullYear();
    const m = diaRef.getUTCMonth() + 1;
    const d = diaRef.getUTCDate();
    if (!dias.includes(diaRef.getUTCDay())) continue;
    for (const hm of horarios) {
      const [hh, mm] = hm.split(':').map(Number);
      const candWallMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
      if (candWallMs < minWallMs) continue;
      if (ocupados.some((o) => Math.abs(o - candWallMs) <= SLOT_TTL_MS)) continue;
      return `${y}-${pad2(m)}-${pad2(d)}T${pad2(hh)}:${pad2(mm)}:00`;
    }
  }
  if (periodoAlvo) return null;
  const fb = partesNaTimezone(new Date(agora.getTime() + 60 * 60 * 1000), tz);
  return `${fb.year}-${pad2(fb.month)}-${pad2(fb.day)}T${pad2(fb.hour)}:${pad2(fb.minute)}:00`;
}

function extrairLegendaDoRoteiro(texto) {
  const s = String(texto || '').replace(/\r\n/g, '\n');
  const m = s.match(/^(?:LEGENDA_INSTAGRAM|LEGENDA DO POST|LEGENDA)\s*:\s*\n?([\s\S]*?)(?:\n\s*(?:HASHTAGS|COPY_META_ADS|PLANO_DE_EFEITOS_E_SOM|ROTEIRO|T[ÍI]TULO)\s*:|$)/im);
  if (!m) return '';
  let leg = m[1].trim();
  const h = s.match(/^HASHTAGS\s*:\s*\n?(.+)$/im);
  if (h && !leg.includes('#')) {
    const tags = h[1].trim();
    if (tags) leg = `${leg}\n\n${tags}`;
  }
  return leg.trim().slice(0, MAX_LEGENDA);
}

function traduzirStatusZernio(st, modoEnvio) {
  const s = String(st || '').toLowerCase();
  if (s === 'published' || s === 'live' || s === 'posted') return 'publicado';
  if (s === 'failed' || s === 'error') return 'erro';
  if (s === 'cancelled' || s === 'canceled' || s === 'deleted') return 'cancelado';
  if (s === 'scheduled' || s === 'pending' || s === 'queued' || s === 'processing') return 'agendado';
  return modoEnvio === 'agora' ? 'publicado' : 'agendado';
}

export function criarInstagram({
  pastaDados = path.join(PASTA_APP, 'instagram'),
  pastaDoProjeto,
  listarProjetos = async () => [],
  publicOrigin = '',
  fetchImpl = globalThis.fetch,
  chaveHmac = null,
  cofre = null,
  log = () => {},
} = {}) {
  const arqConfig = path.join(pastaDados, 'config.json');
  const arqFila = path.join(pastaDados, 'fila.json');
  const secretKeyRaw = chaveHmac || lerChaveMestraFallback() || crypto.randomBytes(32).toString('hex');
  const hmacKey = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(String(secretKeyRaw), 'utf8'), Buffer.from('imobos-studio-zernio-media-v1', 'utf8'), Buffer.from('signed-url-v1', 'utf8'), 32));
  const vault = cofre || criarCofre({
    arquivo: path.join(pastaDados, 'cofre.dat'),
    area: 'Instagram (Zernio)',
    entropia: 'VolktraEditor-Instagram-Zernio-v1',
  });
  const originLimpa = String(publicOrigin || '').trim().replace(/\/+$/, '');

  function lerConfig() {
    const raw = lerJsonSeguro(arqConfig, {});
    return {
      ...CONFIG_PADRAO,
      ...(raw && typeof raw === 'object' ? raw : {}),
      diasSemana: Array.isArray(raw?.diasSemana) && raw.diasSemana.length ? raw.diasSemana : CONFIG_PADRAO.diasSemana,
      horarios: Array.isArray(raw?.horarios) && raw.horarios.length ? raw.horarios : CONFIG_PADRAO.horarios,
      contasCache: Array.isArray(raw?.contasCache) ? raw.contasCache : [],
    };
  }
  function gravarConfig(cfg) { gravarJsonAtomico(arqConfig, cfg); return cfg; }
  function lerFila() {
    const f = lerJsonSeguro(arqFila, []);
    return Array.isArray(f) ? f : [];
  }
  function gravarFila(lista) { gravarJsonAtomico(arqFila, lista.slice(-300)); return lista; }

  function assinar(payloadB64) {
    return crypto.createHmac('sha256', hmacKey).update(payloadB64).digest('base64url');
  }

  function gerarTokenMidia({ projetoId, arquivoRel, ttlSeg = 7200 }) {
    const payload = {
      p: String(projetoId),
      f: String(arquivoRel).replace(/\\/g, '/'),
      exp: Math.floor(Date.now() / 1000) + Math.max(60, Number(ttlSeg) || 7200),
    };
    const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return `${b64}.${assinar(b64)}`;
  }

  function verificarTokenMidia(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const [b64, sig] = parts;
    if (!b64 || !sig) return null;
    const esperado = assinar(b64);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(esperado, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    let data;
    try { data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')); } catch { return null; }
    if (!data || typeof data.p !== 'string' || typeof data.f !== 'string') return null;
    if (!Number.isFinite(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    if (!/^[a-z0-9-]+$/i.test(data.p)) return null;
    const rel = data.f.replace(/\\/g, '/');
    if (rel.startsWith('/') || rel.includes('\0') || rel.split('/').some((seg) => !seg || seg === '.' || seg === '..')) return null;
    const ext = path.extname(rel).toLowerCase();
    if (!ALLOWED_EXT_MIME[ext]) return null;
    return { projetoId: data.p, arquivoRel: rel, ext };
  }

  function coletarMidiaProjeto(projetoId) {
    const pasta = pastaDoProjeto(projetoId);
    if (!pasta || !fs.existsSync(pasta)) return null;
    const carrosselJson = path.join(pasta, 'carrossel', 'carrossel.json');
    if (fs.existsSync(carrosselJson)) {
      const c = lerJsonSeguro(carrosselJson, null);
      const slides = Array.isArray(c?.slides) ? c.slides : [];
      const arquivos = [];
      for (const s of slides) {
        const rel = `carrossel/${String(s || '').replace(/\\/g, '/').replace(/^\/+/, '')}`;
        const full = path.resolve(pasta, rel);
        if (!full.startsWith(path.resolve(pasta) + path.sep) || !fs.existsSync(full)) continue;
        const ext = path.extname(full).toLowerCase();
        if (ALLOWED_EXT_MIME[ext]) arquivos.push(rel);
      }
      if (arquivos.length) return { tipoMidia: 'carrossel', arquivos: arquivos.slice(0, 20), pasta };
    }
    const videoArq = path.join(pasta, 'video_editado.mp4');
    if (fs.existsSync(videoArq)) {
      const st = fs.statSync(videoArq);
      if (st.size > MAX_VIDEO_BYTES) {
        throw new Error(`O vídeo tem ${(st.size / 1048576).toFixed(1)} MB; o limite do Zernio é 300 MB.`);
      }
      return { tipoMidia: 'reel', arquivos: ['video_editado.mp4'], tamanhoBytes: st.size, pasta };
    }
    return null;
  }

  function legendaSugeridaProjeto(pasta) {
    if (!pasta) return '';
    const brief = lerJsonSeguro(path.join(pasta, 'fabrica-brief.json'), null);
    if (brief?.legendaInstagram && String(brief.legendaInstagram).trim()) {
      return String(brief.legendaInstagram).trim().slice(0, MAX_LEGENDA);
    }
    const rotArq = path.join(pasta, 'roteiro.txt');
    if (fs.existsSync(rotArq)) {
      try {
        const parsed = extrairLegendaDoRoteiro(fs.readFileSync(rotArq, 'utf8'));
        if (parsed) return parsed;
      } catch {}
    }
    return '';
  }

  async function zernioReq(apiKey, endpoint, init = {}) {
    const r = await fetchImpl(`${ZERNIO_API_BASE}${endpoint}`, {
      signal: AbortSignal.timeout(20_000),
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });
    if (r.status === 401 || r.status === 403) {
      throw new Error('A chave da API do Zernio foi recusada (HTTP ' + r.status + ').');
    }
    if (r.status === 429) {
      throw new Error('Limite temporário de requisições no Zernio (HTTP 429). Tente em instantes.');
    }
    const txt = await r.text().catch(() => '');
    let data = {};
    try { data = txt ? JSON.parse(txt) : {}; } catch { data = {}; }
    if (!r.ok) {
      const det = data?.error || data?.message || '';
      throw new Error(`Zernio respondeu HTTP ${r.status}${det ? ': ' + String(det).slice(0, 180) : '.'}`);
    }
    return data;
  }

  async function listarContasZernio(apiKey) {
    const d = await zernioReq(apiKey, '/accounts');
    const arr = Array.isArray(d.accounts) ? d.accounts : (Array.isArray(d) ? d : []);
    return arr
      .filter((a) => String(a?.platform || '').toLowerCase() === 'instagram')
      .map((a) => ({
        id: String(a._id || a.id || ''),
        username: String(a.username || '').replace(/^@/, ''),
        profileId: typeof a.profileId === 'string' ? a.profileId : String(a.profileId?._id || ''),
        isActive: a.isActive !== false,
      }))
      .filter((a) => a.id);
  }

  async function despacharParaZernio({ apiKey, item, midia }) {
    if (!originLimpa || !/^https?:\/\//i.test(originLimpa)) {
      throw new Error('STUDIO_PUBLIC_ORIGIN não configurado neste servidor para gerar URL pública da mídia.');
    }
    const mediaItems = midia.arquivos.map((rel) => {
      const token = gerarTokenMidia({ projetoId: item.projetoId, arquivoRel: rel, ttlSeg: 7200 });
      const fileBase = encodeURIComponent(path.basename(rel));
      const ext = path.extname(rel).toLowerCase();
      return {
        type: VIDEO_EXTS.has(ext) ? 'video' : 'image',
        url: `${originLimpa}/pub/zernio/${token}/${fileBase}`,
      };
    });

    const platformObj = {
      platform: 'instagram',
      accountId: item.accountId,
      ...(midia.tipoMidia === 'reel' ? { platformSpecificData: { shareToFeed: item.compartilharNoFeed !== false } } : {}),
    };

    const body = {
      content: item.legenda,
      mediaItems,
      platforms: [platformObj],
      ...(item.modoEnvio === 'agora'
        ? { publishNow: true }
        : { scheduledFor: item.agendadoPara, timezone: item.timezone || 'America/Sao_Paulo' }),
    };

    const resp = await zernioReq(apiKey, '/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const postObj = resp.post || resp;
    const postId = String(postObj._id || postObj.id || '');
    const status = traduzirStatusZernio(postObj.status, item.modoEnvio);
    return { postId, status, rawStatus: String(postObj.status || '') };
  }

  async function lerChave() {
    return (await vault.ler('zernio-api-key').catch(() => '')) || '';
  }

  async function rotasPublicas(req, res, rota) {
    if (!rota.startsWith('/pub/zernio/')) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end(); return true;
    }
    const m = rota.match(/^\/pub\/zernio\/([^/]+)\/([^/]+)$/);
    if (!m) { res.writeHead(404); res.end(); return true; }
    const info = verificarTokenMidia(m[1]);
    if (!info) { res.writeHead(403); res.end(); return true; }
    const pasta = pastaDoProjeto(info.projetoId);
    if (!pasta) { res.writeHead(404); res.end(); return true; }
    const root = path.resolve(pasta);
    const target = path.resolve(root, info.arquivoRel);
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404); res.end(); return true;
    }
    const stat = fs.statSync(target);
    const total = stat.size;
    const mime = ALLOWED_EXT_MIME[info.ext] || 'application/octet-stream';
    if (req.method === 'HEAD') {
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=300',
      });
      res.end(); return true;
    }
    const range = String(req.headers?.range || '');
    if (range) {
      const rm = range.match(/^bytes=(\d*)-(\d*)$/);
      if (!rm) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end(); return true;
      }
      let start = rm[1] === '' ? 0 : parseInt(rm[1], 10);
      let end = rm[2] === '' ? total - 1 : parseInt(rm[2], 10);
      if (rm[1] === '' && rm[2] !== '') {
        start = Math.max(0, total - parseInt(rm[2], 10));
        end = total - 1;
      }
      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= total || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end(); return true;
      }
      end = Math.min(end, total - 1);
      res.writeHead(206, {
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': end - start + 1,
        'Cache-Control': 'private, max-age=300',
      });
      fs.createReadStream(target, { start, end }).pipe(res);
      return true;
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Content-Length': total,
      'Cache-Control': 'private, max-age=300',
    });
    fs.createReadStream(target).pipe(res);
    return true;
  }

  async function aoTerminarProjeto(id, e, { etapa = () => {} } = {}) {
    if (!e || e.status !== 'pronto') return;
    const pasta = pastaDoProjeto(id);
    if (!pasta) return;
    const ped = lerJsonSeguro(path.join(pasta, 'pedido.json'), null);
    if (!ped || (!ped.fabrica && !ped.instagramAuto)) return;
    let midia = null;
    try { midia = coletarMidiaProjeto(id); } catch { return; }
    if (!midia) return;

    const fila = lerFila();
    if (fila.some((it) => it.projetoId === id && ['rascunho', 'agendado', 'publicado'].includes(it.status))) return;

    const cfg = lerConfig();
    const legenda = legendaSugeridaProjeto(pasta) || String(ped.titulo || '').trim();
    const slot = String(ped.radar?.agendadoPara || '').trim() || proximoHorarioLivre(cfg, fila);
    const agoraIso = new Date().toISOString();
    const baseItem = {
      id: `ig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projetoId: id,
      titulo: String(ped.titulo || id),
      tipoMidia: midia.tipoMidia,
      accountId: cfg.contaPadraoId || '',
      username: cfg.contaPadraoUser || '',
      legenda,
      legendaHash: normalizarLegendaHash(legenda),
      modoEnvio: 'agendar',
      agendadoPara: slot,
      turno: classificarTurno(slot),
      timezone: cfg.timezone || 'America/Sao_Paulo',
      compartilharNoFeed: cfg.compartilharNoFeed !== false,
      status: 'rascunho',
      zernioPostId: '',
      erro: null,
      criadoEm: agoraIso,
      atualizadoEm: agoraIso,
    };

    const modoEfetivo = ['aprovacao', 'piloto-automatico'].includes(ped.radar?.modoPublicacao)
      ? ped.radar.modoPublicacao
      : cfg.modo;
    const apiKey = await lerChave();
    const check = validarLegendaInstagram(legenda, { fila, accountId: cfg.contaPadraoId, exigirUnica24h: true });
    if (modoEfetivo === 'piloto-automatico' && apiKey && cfg.contaPadraoId && check.ok) {
      try {
        const resZ = await despacharParaZernio({ apiKey, item: baseItem, midia });
        baseItem.zernioPostId = resZ.postId;
        baseItem.status = resZ.status;
        fila.push(baseItem);
        gravarFila(fila);
        etapa(`📲 Agendado automaticamente no Instagram (@${cfg.contaPadraoUser || cfg.contaPadraoId}) para ${slot}`);
        log(`[instagram] autopilot agendou ${id} -> ${resZ.postId}`);
        return;
      } catch (err) {
        baseItem.erro = err.message;
        log(`[instagram] autopilot falhou em ${id}: ${err.message}`);
      }
    }
    fila.push(baseItem);
    gravarFila(fila);
    etapa('📲 Rascunho do Instagram salvo para aprovação (Meu canal → Instagram)');
  }

  function montarResumoHorarios(cfg, fila, agora = new Date()) {
    const horariosDetalhados = (cfg.horarios || []).map((h) => ({ horario: h, ...descreverPeriodoHorario(h) }));
    const proximoSlot = proximoHorarioLivre(cfg, fila, agora);
    return {
      horariosDetalhados,
      proximoSlot,
      proximoSlotPeriodo: proximoSlot ? descreverPeriodoHorario(proximoSlot) : null,
      proximosPorPeriodo: {
        manha: proximoHorarioLivre(cfg, fila, agora, { periodo: 'manha' }),
        tarde: proximoHorarioLivre(cfg, fila, agora, { periodo: 'tarde' }),
        noite: proximoHorarioLivre(cfg, fila, agora, { periodo: 'noite' }),
      },
    };
  }

  async function rotas(req, res, rota, url, { json, lerCorpo }) {
    if (!rota.startsWith('/api/instagram/')) return false;
    const corpo = async () => JSON.parse((await lerCorpo(req, 120_000)) || '{}');
    try {
      if (rota === '/api/instagram/status' && req.method === 'GET') {
        const chave = await lerChave();
        const cfg = lerConfig();
        const fila = lerFila();
        const resumoHorarios = montarResumoHorarios(cfg, fila);
        json(res, 200, {
          conectado: Boolean(chave),
          chaveFim: chave ? `…${chave.slice(-4)}` : null,
          contas: cfg.contasCache || [],
          config: {
            contaPadraoId: cfg.contaPadraoId,
            contaPadraoUser: cfg.contaPadraoUser,
            modo: cfg.modo,
            diasSemana: cfg.diasSemana,
            horarios: cfg.horarios,
            timezone: cfg.timezone,
            compartilharNoFeed: cfg.compartilharNoFeed !== false,
          },
          ...resumoHorarios,
          totalFila: fila.filter((it) => ['rascunho', 'agendado'].includes(it.status)).length,
        }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/instagram/chave' && req.method === 'POST') {
        const d = await corpo();
        const chave = String(d.chave || '').trim();
        if (chave.length < 10) { json(res, 400, { erro: 'Cole a chave de API do Zernio inteira.' }); return true; }
        const contas = await listarContasZernio(chave);
        await vault.gravar('zernio-api-key', chave);
        const cfg = lerConfig();
        cfg.contasCache = contas;
        if (!cfg.contaPadraoId && contas.length) {
          cfg.contaPadraoId = contas[0].id;
          cfg.contaPadraoUser = contas[0].username;
        }
        gravarConfig(cfg);
        log(`[instagram] chave Zernio validada e salva (${contas.length} conta(s) Instagram)`);
        json(res, 200, { ok: true, contas, config: cfg }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/instagram/chave' && req.method === 'DELETE') {
        await vault.apagar('zernio-api-key');
        json(res, 200, { ok: true });
        return true;
      }

      if (rota === '/api/instagram/contas' && req.method === 'GET') {
        const chave = await lerChave();
        if (!chave) { json(res, 400, { erro: 'Configure a chave do Zernio primeiro.' }); return true; }
        const contas = await listarContasZernio(chave);
        const cfg = lerConfig();
        cfg.contasCache = contas;
        if (!cfg.contaPadraoId && contas.length) {
          cfg.contaPadraoId = contas[0].id;
          cfg.contaPadraoUser = contas[0].username;
        }
        gravarConfig(cfg);
        json(res, 200, { contas }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/instagram/config' && req.method === 'POST') {
        const d = await corpo();
        const cfg = lerConfig();
        if (d.modo !== undefined) {
          if (!['aprovacao', 'piloto-automatico'].includes(d.modo)) {
            json(res, 400, { erro: 'Modo inválido (use aprovacao ou piloto-automatico).' }); return true;
          }
          cfg.modo = d.modo;
        }
        if (Array.isArray(d.diasSemana)) {
          const dias = [...new Set(d.diasSemana.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
          if (!dias.length) { json(res, 400, { erro: 'Escolha pelo menos 1 dia da semana.' }); return true; }
          cfg.diasSemana = dias;
        }
        if (Array.isArray(d.horarios)) {
          const invalidos = [];
          const hrsNorm = [];
          for (const rawH of d.horarios) {
            const norm = normalizarHorario(rawH);
            if (!norm) {
              const txt = String(rawH || '').trim();
              if (txt) invalidos.push(txt);
            } else {
              hrsNorm.push(norm);
            }
          }
          if (invalidos.length) {
            json(res, 400, { erro: `Horário inválido: "${invalidos[0]}". Use formato 24h (ex.: 10:00, 18:00).` }); return true;
          }
          const hrs = [...new Set(hrsNorm)].sort();
          if (!hrs.length) { json(res, 400, { erro: 'Informe pelo menos 1 horário válido (HH:mm).' }); return true; }
          cfg.horarios = hrs;
        }
        if (typeof d.timezone === 'string' && d.timezone.trim()) cfg.timezone = d.timezone.trim().slice(0, 60);
        if (typeof d.compartilharNoFeed === 'boolean') cfg.compartilharNoFeed = d.compartilharNoFeed;
        if (typeof d.contaPadraoId === 'string') {
          cfg.contaPadraoId = d.contaPadraoId.trim();
          const found = (cfg.contasCache || []).find((c) => c.id === cfg.contaPadraoId);
          cfg.contaPadraoUser = found?.username || String(d.contaPadraoUser || '').replace(/^@/, '').trim();
        }
        gravarConfig(cfg);
        json(res, 200, { ok: true, config: cfg, ...montarResumoHorarios(cfg, lerFila()) });
        return true;
      }

      if (rota === '/api/instagram/projetos-prontos' && req.method === 'GET') {
        const lista = await listarProjetos();
        const fila = lerFila();
        const out = [];
        for (const p of lista) {
          let midia = null;
          try { midia = coletarMidiaProjeto(p.id); } catch { continue; }
          if (!midia) continue;
          const ult = [...fila].reverse().find((it) => it.projetoId === p.id && it.status !== 'cancelado') || null;
          out.push({
            id: p.id,
            titulo: p.titulo || p.id,
            tipoMidia: midia.tipoMidia,
            qtdArquivos: midia.arquivos.length,
            legendaSugerida: legendaSugeridaProjeto(midia.pasta),
            miniatura: p.miniatura || null,
            criadoEm: p.criadoEm || null,
            ultimaPublicacao: ult ? { id: ult.id, status: ult.status, agendadoPara: ult.agendadoPara } : null,
          });
        }
        json(res, 200, out);
        return true;
      }

      if (rota === '/api/instagram/publicacoes' && req.method === 'GET') {
        let fila = lerFila();
        if (url?.searchParams?.get('sincronizar') === '1') {
          const chave = await lerChave();
          if (chave) {
            try {
              const d = await zernioReq(chave, '/posts?limit=30');
              const remotos = Array.isArray(d.posts) ? d.posts : (Array.isArray(d) ? d : []);
              const porId = new Map(remotos.map((p) => [String(p._id || p.id || ''), p]));
              let mudou = false;
              for (const it of fila) {
                if (!it.zernioPostId || !porId.has(it.zernioPostId)) continue;
                const rp = porId.get(it.zernioPostId);
                const novo = traduzirStatusZernio(rp.status, it.modoEnvio);
                if (novo !== it.status) {
                  it.status = novo;
                  it.atualizadoEm = new Date().toISOString();
                  mudou = true;
                }
              }
              if (mudou) gravarFila(fila);
            } catch (e) {
              log(`[instagram] falha ao sincronizar posts: ${e.message}`);
            }
          }
        }
        json(res, 200, [...fila].reverse());
        return true;
      }

      if (rota === '/api/instagram/publicar' && req.method === 'POST') {
        const d = await corpo();
        const projetoId = String(d.projetoId || '').trim();
        if (!projetoId) { json(res, 400, { erro: 'Escolha um projeto pronto.' }); return true; }
        const midia = coletarMidiaProjeto(projetoId);
        if (!midia) { json(res, 404, { erro: 'Projeto não encontrado ou ainda sem vídeo/carrossel renderizado.' }); return true; }
        const cfg = lerConfig();
        const fila = lerFila();
        const modoEnvio = ['rascunho', 'agendar', 'agora'].includes(d.modoEnvio) ? d.modoEnvio : 'rascunho';
        const accountId = String(d.accountId || cfg.contaPadraoId || '').trim();
        const contaObj = (cfg.contasCache || []).find((c) => c.id === accountId);
        const username = contaObj?.username || (accountId === cfg.contaPadraoId ? cfg.contaPadraoUser : '');
        const legenda = String(d.legenda ?? legendaSugeridaProjeto(midia.pasta)).trim();

        const valid = validarLegendaInstagram(legenda, {
          fila,
          accountId,
          exigirUnica24h: modoEnvio !== 'rascunho',
        });
        if (!valid.ok) { json(res, 400, { erro: valid.erro }); return true; }

        let titulo = projetoId;
        try { titulo = JSON.parse(fs.readFileSync(path.join(midia.pasta, 'pedido.json'), 'utf8')).titulo || projetoId; } catch {}

        const agoraIso = new Date().toISOString();
        const periodoReq = ['manha', 'tarde', 'noite'].includes(d.periodo) ? d.periodo : '';
        const agendadoPara = modoEnvio === 'agora'
          ? ''
          : (String(d.agendadoPara || '').trim()
            || (periodoReq ? proximoHorarioLivre(cfg, fila, new Date(), { periodo: periodoReq }) : '')
            || proximoHorarioLivre(cfg, fila));
        const item = {
          id: `ig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          projetoId,
          titulo,
          tipoMidia: midia.tipoMidia,
          accountId,
          username,
          legenda,
          legendaHash: valid.hash,
          modoEnvio,
          agendadoPara,
          turno: agendadoPara ? classificarTurno(agendadoPara) : classificarTurno(partesBrt(new Date()).horaNum),
          timezone: cfg.timezone || 'America/Sao_Paulo',
          compartilharNoFeed: d.compartilharNoFeed !== undefined ? Boolean(d.compartilharNoFeed) : (cfg.compartilharNoFeed !== false),
          status: 'rascunho',
          zernioPostId: '',
          erro: null,
          criadoEm: agoraIso,
          atualizadoEm: agoraIso,
        };

        if (modoEnvio !== 'rascunho') {
          const chave = await lerChave();
          if (!chave) { json(res, 400, { erro: 'Conecte sua chave do Zernio antes de agendar ou publicar.' }); return true; }
          if (!accountId) { json(res, 400, { erro: 'Selecione a conta do Instagram.' }); return true; }
          const resZ = await despacharParaZernio({ apiKey: chave, item, midia });
          item.zernioPostId = resZ.postId;
          item.status = resZ.status;
        }

        fila.push(item);
        gravarFila(fila);
        log(`[instagram] ${item.id} (${item.status}) projeto=${projetoId}`);
        json(res, 201, item);
        return true;
      }

      const mAprovar = rota.match(/^\/api\/instagram\/publicacoes\/([a-z0-9-]+)\/aprovar$/);
      if (mAprovar && req.method === 'POST') {
        const id = mAprovar[1];
        const d = await corpo();
        const fila = lerFila();
        const item = fila.find((it) => it.id === id);
        if (!item) { json(res, 404, { erro: 'Publicação não encontrada.' }); return true; }
        const midia = coletarMidiaProjeto(item.projetoId);
        if (!midia) { json(res, 404, { erro: 'Mídia do projeto não encontrada.' }); return true; }
        const cfg = lerConfig();
        const chave = await lerChave();
        if (!chave) { json(res, 400, { erro: 'Conecte sua chave do Zernio antes de aprovar.' }); return true; }

        if (d.legenda !== undefined) item.legenda = String(d.legenda).trim();
        if (d.accountId) item.accountId = String(d.accountId).trim();
        if (!item.accountId) item.accountId = cfg.contaPadraoId || '';
        if (!item.accountId) { json(res, 400, { erro: 'Selecione a conta do Instagram.' }); return true; }
        const contaObj = (cfg.contasCache || []).find((c) => c.id === item.accountId);
        if (contaObj) item.username = contaObj.username;

        const periodoReq = ['manha', 'tarde', 'noite'].includes(d.periodo) ? d.periodo : '';
        item.modoEnvio = d.modoEnvio === 'agora' ? 'agora' : 'agendar';
        item.agendadoPara = item.modoEnvio === 'agora'
          ? ''
          : (String(d.agendadoPara || '').trim()
            || (periodoReq ? proximoHorarioLivre(cfg, fila, new Date(), { periodo: periodoReq }) : '')
            || item.agendadoPara
            || proximoHorarioLivre(cfg, fila));
        item.turno = item.agendadoPara ? classificarTurno(item.agendadoPara) : classificarTurno(partesBrt(new Date()).horaNum);

        const valid = validarLegendaInstagram(item.legenda, {
          fila,
          accountId: item.accountId,
          ignorarId: item.id,
          exigirUnica24h: true,
        });
        if (!valid.ok) { json(res, 400, { erro: valid.erro }); return true; }
        item.legendaHash = valid.hash;
        item.erro = null;

        try {
          const resZ = await despacharParaZernio({ apiKey: chave, item, midia });
          item.zernioPostId = resZ.postId;
          item.status = resZ.status;
          item.atualizadoEm = new Date().toISOString();
          gravarFila(fila);
          json(res, 200, item);
        } catch (err) {
          item.status = 'erro';
          item.erro = err.message;
          item.atualizadoEm = new Date().toISOString();
          gravarFila(fila);
          json(res, 400, { erro: err.message });
        }
        return true;
      }

      const mDel = rota.match(/^\/api\/instagram\/publicacoes\/([a-z0-9-]+)$/);
      if (mDel && req.method === 'DELETE') {
        const id = mDel[1];
        const fila = lerFila();
        const idx = fila.findIndex((it) => it.id === id);
        if (idx < 0) { json(res, 404, { erro: 'Publicação não encontrada.' }); return true; }
        const item = fila[idx];
        if (item.status === 'agendado' && item.zernioPostId) {
          const chave = await lerChave();
          if (chave) {
            try {
              await zernioReq(chave, `/posts/${encodeURIComponent(item.zernioPostId)}`, { method: 'DELETE' });
            } catch (e) {
              if (!/HTTP 404/.test(e.message)) { json(res, 400, { erro: `Não consegui cancelar no Zernio: ${e.message}` }); return true; }
            }
          }
        }
        fila.splice(idx, 1);
        gravarFila(fila);
        json(res, 200, { ok: true });
        return true;
      }

      return false;
    } catch (e) {
      json(res, 400, { erro: e.message });
      return true;
    }
  }

  let ultimoSyncMs = 0;

  async function sincronizarComZernio({ forcar = false } = {}) {
    const agora = Date.now();
    if (!forcar && agora - ultimoSyncMs < 60_000) return false;
    const chave = await lerChave();
    if (!chave) return false;
    ultimoSyncMs = agora;
    try {
      const fila = lerFila();
      const d = await zernioReq(chave, '/posts?limit=30');
      const remotos = Array.isArray(d.posts) ? d.posts : (Array.isArray(d) ? d : []);
      const porId = new Map(remotos.map((p) => [String(p._id || p.id || ''), p]));
      let mudou = false;
      for (const it of fila) {
        if (!it.zernioPostId || !porId.has(it.zernioPostId)) continue;
        const rp = porId.get(it.zernioPostId);
        const novo = traduzirStatusZernio(rp.status, it.modoEnvio);
        if (novo !== it.status) {
          it.status = novo;
          it.atualizadoEm = new Date().toISOString();
          mudou = true;
        }
      }
      if (mudou) gravarFila(fila);
      return mudou;
    } catch (e) {
      log(`[instagram] falha ao sincronizar posts: ${e.message}`);
      return false;
    }
  }

  function partesBrt(dateObj) {
    const p = partesNaTimezone(dateObj, 'America/Sao_Paulo');
    return {
      data: `${p.year}-${pad2(p.month)}-${pad2(p.day)}`,
      horaTxt: `${pad2(p.hour)}:${pad2(p.minute)}`,
      horaNum: p.hour,
    };
  }

  async function resumoOperacional({ sincronizar = false, agora = new Date() } = {}) {
    if (sincronizar) await sincronizarComZernio({ forcar: false });
    const chave = await lerChave();
    const cfg = lerConfig();
    const fila = lerFila();
    const ref = partesBrt(agora);

    const turnoVazio = () => ({ publicados: 0, agendados: 0, rascunhos: 0, erros: 0, itens: [] });
    const porTurno = { manha: turnoVazio(), tarde: turnoVazio(), noite: turnoVazio() };
    const proximos = [];
    let totalRascunhos = 0;
    let totalErros = 0;

    for (const it of fila) {
      if (!it || it.status === 'cancelado') continue;
      if (it.status === 'rascunho') totalRascunhos += 1;
      if (it.status === 'erro') totalErros += 1;

      const slotLocal = String(it.agendadoPara || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
      let itemData = '';
      let itemHora = 0;
      if (slotLocal) {
        itemData = slotLocal[1];
        itemHora = Number(slotLocal[2]);
      } else {
        const refTs = Date.parse(it.atualizadoEm || it.criadoEm || '');
        if (Number.isFinite(refTs)) {
          const p = partesBrt(new Date(refTs));
          itemData = p.data;
          itemHora = p.horaNum;
        }
      }

      if (it.status === 'agendado') {
        proximos.push({
          id: it.id,
          titulo: String(it.titulo || it.projetoId || '').slice(0, 90),
          tipoMidia: it.tipoMidia || 'reel',
          status: it.status,
          agendadoPara: it.agendadoPara || '',
        });
      }

      if (itemData === ref.data) {
        const bucket = porTurno[classificarTurno(itemHora)];
        if (it.status === 'publicado') bucket.publicados += 1;
        else if (it.status === 'agendado') bucket.agendados += 1;
        else if (it.status === 'rascunho') bucket.rascunhos += 1;
        else if (it.status === 'erro') bucket.erros += 1;
        if (bucket.itens.length < 5) {
          bucket.itens.push({
            id: it.id,
            titulo: String(it.titulo || it.projetoId || '').slice(0, 90),
            tipoMidia: it.tipoMidia || 'reel',
            status: it.status,
            agendadoPara: it.agendadoPara || '',
            erro: it.erro ? String(it.erro).slice(0, 140) : null,
          });
        }
      }
    }

    proximos.sort((a, b) => String(a.agendadoPara).localeCompare(String(b.agendadoPara)));
    const resumoHoje = {
      publicados: porTurno.manha.publicados + porTurno.tarde.publicados + porTurno.noite.publicados,
      agendados: porTurno.manha.agendados + porTurno.tarde.agendados + porTurno.noite.agendados,
      rascunhos: porTurno.manha.rascunhos + porTurno.tarde.rascunhos + porTurno.noite.rascunhos,
      erros: porTurno.manha.erros + porTurno.tarde.erros + porTurno.noite.erros,
      por_turno: porTurno,
    };

    return {
      conectado_instagram: Boolean(chave),
      conta_instagram: cfg.contaPadraoUser || '',
      modo_instagram: cfg.modo || 'aprovacao',
      hoje_data: ref.data,
      agora_brt: `${ref.data} ${ref.horaTxt}`,
      turno_atual: classificarTurno(ref.horaNum),
      total_rascunhos_fila: totalRascunhos,
      total_erros_fila: totalErros,
      hoje: resumoHoje,
      proximos_agendados: proximos.slice(0, 5),
    };
  }

  async function aprovarItem(id, d = {}) {
    const fila = lerFila();
    const item = fila.find((it) => it.id === id);
    if (!item) throw Object.assign(new Error('Publicação não encontrada.'), { statusCode: 404 });
    const midia = coletarMidiaProjeto(item.projetoId);
    if (!midia) throw Object.assign(new Error('Mídia do projeto não encontrada.'), { statusCode: 404 });
    const cfg = lerConfig();
    const chave = await lerChave();
    if (!chave) throw Object.assign(new Error('Conecte sua chave do Zernio antes de aprovar.'), { statusCode: 400 });

    if (d.legenda !== undefined) item.legenda = String(d.legenda).trim();
    if (d.accountId) item.accountId = String(d.accountId).trim();
    if (!item.accountId) item.accountId = cfg.contaPadraoId || '';
    if (!item.accountId) throw Object.assign(new Error('Selecione a conta do Instagram.'), { statusCode: 400 });
    const contaObj = (cfg.contasCache || []).find((c) => c.id === item.accountId);
    if (contaObj) item.username = contaObj.username;

    const periodoReq = ['manha', 'tarde', 'noite'].includes(d.periodo) ? d.periodo : '';
    item.modoEnvio = d.modoEnvio === 'agora' ? 'agora' : 'agendar';
    item.agendadoPara = item.modoEnvio === 'agora'
      ? ''
      : (String(d.agendadoPara || '').trim()
        || (periodoReq ? proximoHorarioLivre(cfg, fila, new Date(), { periodo: periodoReq }) : '')
        || item.agendadoPara
        || proximoHorarioLivre(cfg, fila));
    item.turno = item.agendadoPara ? classificarTurno(item.agendadoPara) : classificarTurno(partesBrt(new Date()).horaNum);

    const valid = validarLegendaInstagram(item.legenda, {
      fila,
      accountId: item.accountId,
      ignorarId: item.id,
      exigirUnica24h: true,
    });
    if (!valid.ok) throw Object.assign(new Error(valid.erro), { statusCode: 400 });
    item.legendaHash = valid.hash;
    item.erro = null;

    try {
      const resZ = await despacharParaZernio({ apiKey: chave, item, midia });
      item.zernioPostId = resZ.postId;
      item.status = resZ.status;
      item.atualizadoEm = new Date().toISOString();
      gravarFila(fila);
      return item;
    } catch (err) {
      item.status = 'erro';
      item.erro = err.message;
      item.atualizadoEm = new Date().toISOString();
      gravarFila(fila);
      throw Object.assign(new Error(err.message), { statusCode: 400 });
    }
  }

  return {
    rotas,
    rotasPublicas,
    aoTerminarProjeto,
    aprovarItem,
    resumoOperacional,
    gerarTokenMidia,
    verificarTokenMidia,
    coletarMidiaProjeto,
    lerConfig,
    gravarConfig,
    lerFila,
  };
}
