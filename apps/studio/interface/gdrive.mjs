// =====================================================================================
// imobOS Studio — Backup Automático no Google Drive (OAuth 2.0 + PKCE + escopo drive.file)
// Organiza automaticamente os criativos renderizados:
//   - Vídeos:     <pastaRaiz> / <pastaVideos> / <Nome do Estilo> / <projeto>.mp4 (+ roteiro/legenda)
//   - Carrosséis: <pastaRaiz> / <pastaCarrosseis> / <Projeto> / slide-01.jpg ... (+ legenda.txt)
// Credenciais e tokens ficam cifrados em AES-256-GCM no cofre local (cofre.dat).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { criarCofre } from './youtube/cofre.mjs';
import { criarFluxos, criarOAuth, urlDeLogin } from './youtube/oauth.mjs';
import { PASTA_APP } from './janela.mjs';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const MAX_HISTORICO = 80;
const STREAM_THRESHOLD_BYTES = 10 * 1024 * 1024;
const MIME_POR_EXT = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export const CONFIG_DRIVE_PADRAO = {
  ativo: true,
  pastaRaiz: 'imobOS Studio',
  pastaVideos: 'Vídeos',
  pastaCarrosseis: 'Carrosséis',
  pastaCriativos: 'Criativos',
  organizarPorEstilo: true,
  enviarRoteiroELegenda: true,
  limparLocalAposDias: 14, // 0 = desativado; remove apenas mídia pesada local após backup confirmado no Drive
  contaEmail: '',
  contaNome: '',
  folderCache: {},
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

function limparNomePasta(txt, fallback = 'Geral') {
  const limpo = String(txt || '')
    .replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return limpo || fallback;
}

function limparSlugArquivo(txt, fallback = 'criativo') {
  const s = String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || fallback;
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function escDriveQuery(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

const paginaRetornoDrive = (ok, titulo, texto) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>imobOS Studio · Google Drive</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#17120f;color:#faf7f5;font-family:"Segoe UI",system-ui,sans-serif}
.c{max-width:460px;padding:32px;border:1px solid #3d342f;border-radius:14px;background:#211c19;text-align:center}
.i{font-size:40px;color:${ok ? '#22c55e' : '#f87171'}}h1{font-size:20px;margin:10px 0}p{color:#b8afa8;line-height:1.5;font-size:14px}</style></head>
<body><div class="c"><div class="i">${ok ? '✔' : '✖'}</div><h1>${escHtml(titulo)}</h1><p>${texto}</p><p>Pode fechar esta aba e voltar ao imobOS Studio.</p></div>
<script>
try { if (window.opener && location.origin) window.opener.postMessage({ tipo: 'gdrive-conectado', ok: ${ok ? 'true' : 'false'} }, location.origin); } catch {}
${ok ? 'setTimeout(() => window.close(), 1800);' : ''}
</script></body></html>`;

/**
 * Resolve o caminho de pastas no Google Drive para um projeto.
 * Vídeos:     [pastaRaiz, pastaVideos, <Estilo>] (ou sem <Estilo> se organizarPorEstilo=false)
 * Carrosséis: [pastaRaiz, pastaCarrosseis, <Titulo do Projeto>]
 */
export function resolverDestinoDrive(ped = {}, tipoMidia = 'video', cfg = {}) {
  const c = { ...CONFIG_DRIVE_PADRAO, ...(cfg || {}) };
  const raiz = limparNomePasta(c.pastaRaiz, 'imobOS Studio');
  const normTipo = tipoMidia === 'carrossel' ? 'carrossel' : 'video';

  const dc = ped?.fabrica?.driveCriativo || ped?.driveCriativo || null;
  if (dc && (dc.pastaNome || dc.driveFolderId)) {
    const pastaCri = limparNomePasta(c.pastaCriativos, 'Criativos');
    const nomePasta = limparNomePasta(dc.pastaNome || ped?.titulo || ped?.id || 'Criativo', 'Criativo');
    const estiloCri = normTipo === 'video'
      ? limparNomePasta(ped?.fabrica?.meuEstiloNome || ped?.fabrica?.formatoNome || ped?.estilo || 'Geral', 'Geral')
      : null;
    return {
      tipoMidia: normTipo,
      estilo: estiloCri,
      caminho: [raiz, pastaCri, nomePasta],
      driveFolderId: String(dc.driveFolderId || ''),
    };
  }

  if (normTipo === 'carrossel') {
    const pastaCar = limparNomePasta(c.pastaCarrosseis, 'Carrosséis');
    const tituloPasta = limparNomePasta(ped?.titulo || ped?.id || 'Carrossel', 'Carrossel');
    return {
      tipoMidia: 'carrossel',
      estilo: null,
      caminho: [raiz, pastaCar, tituloPasta],
    };
  }

  const pastaVid = limparNomePasta(c.pastaVideos, 'Vídeos');
  const estiloBruto = ped?.fabrica?.meuEstiloNome
    || ped?.fabrica?.formatoNome
    || ped?.estilo
    || 'Geral';
  const estiloLimpo = limparNomePasta(estiloBruto, 'Geral');
  return {
    tipoMidia: 'video',
    estilo: estiloLimpo,
    caminho: c.organizarPorEstilo === false ? [raiz, pastaVid] : [raiz, pastaVid, estiloLimpo],
  };
}

function extrairLegendaTexto(pasta) {
  const brief = lerJsonSeguro(path.join(pasta, 'fabrica-brief.json'), null);
  if (brief?.legendaInstagram && String(brief.legendaInstagram).trim()) {
    return String(brief.legendaInstagram).trim();
  }
  const rotArq = path.join(pasta, 'roteiro.txt');
  if (fs.existsSync(rotArq)) {
    try { return fs.readFileSync(rotArq, 'utf8').trim(); } catch {}
  }
  return '';
}

function coletarArquivosBackup(pasta, ped = {}, cfg = {}) {
  if (!pasta || !fs.existsSync(pasta)) return null;
  const base = limparSlugArquivo(ped?.titulo || ped?.id || path.basename(pasta), 'criativo');
  const enviarTexto = cfg?.enviarRoteiroELegenda !== false;

  const carrosselJson = path.join(pasta, 'carrossel', 'carrossel.json');
  if (fs.existsSync(carrosselJson)) {
    const cj = lerJsonSeguro(carrosselJson, null);
    const slides = Array.isArray(cj?.slides) ? cj.slides : [];
    const arquivos = [];
    const root = path.resolve(pasta);
    slides.forEach((s, idx) => {
      const rel = `carrossel/${String(s || '').replace(/\\/g, '/').replace(/^\/+/, '')}`;
      const full = path.resolve(root, rel);
      if (!full.startsWith(root + path.sep) || !fs.existsSync(full)) return;
      const ext = path.extname(full).toLowerCase();
      const mimeType = MIME_POR_EXT[ext];
      if (!mimeType) return;
      arquivos.push({
        nome: `slide-${String(idx + 1).padStart(2, '0')}${ext}`,
        mimeType,
        filePath: full,
      });
    });
    if (arquivos.length) {
      if (enviarTexto) {
        const leg = extrairLegendaTexto(pasta);
        if (leg) arquivos.push({ nome: 'legenda.txt', mimeType: 'text/plain; charset=utf-8', textoConteudo: leg });
      }
      return { tipoMidia: 'carrossel', arquivos };
    }
  }

  const videoArq = path.join(pasta, 'video_editado.mp4');
  if (fs.existsSync(videoArq)) {
    const arquivos = [{ nome: `${base}.mp4`, mimeType: 'video/mp4', filePath: videoArq }];
    if (enviarTexto) {
      const rotArq = path.join(pasta, 'roteiro.txt');
      if (fs.existsSync(rotArq)) {
        try {
          const rot = fs.readFileSync(rotArq, 'utf8').trim();
          if (rot) arquivos.push({ nome: `${base}-roteiro.txt`, mimeType: 'text/plain; charset=utf-8', textoConteudo: rot });
        } catch {}
      }
      const brief = lerJsonSeguro(path.join(pasta, 'fabrica-brief.json'), null);
      if (brief?.legendaInstagram && String(brief.legendaInstagram).trim()) {
        arquivos.push({ nome: `${base}-legenda.txt`, mimeType: 'text/plain; charset=utf-8', textoConteudo: String(brief.legendaInstagram).trim() });
      }
    }
    return { tipoMidia: 'video', arquivos };
  }
  return null;
}

export function criarGDrive({
  pastaDados = path.join(PASTA_APP, 'gdrive'),
  pastaDoProjeto,
  listarProjetos = async () => [],
  publicOrigin = '',
  porta = 4600,
  fetchImpl = globalThis.fetch,
  cofre = null,
  oauth = null,
  fluxos = null,
  obterProjetosEmUso = () => new Set(),
  log = () => {},
} = {}) {
  const arqConfig = path.join(pastaDados, 'config.json');
  const arqHist = path.join(pastaDados, 'historico.json');
  const vault = cofre || criarCofre({
    arquivo: path.join(pastaDados, 'cofre.dat'),
    area: 'Google Drive',
    entropia: 'VolktraEditor-GoogleDrive-v1',
  });
  const oauthCli = oauth || criarOAuth({ fetch: fetchImpl });
  const fluxosPkce = fluxos || criarFluxos();
  const originLimpa = String(publicOrigin || '').trim().replace(/\/+$/, '');
  const redirectUri = originLimpa
    ? `${originLimpa}/oauth/drive/callback`
    : `http://127.0.0.1:${porta}/oauth/drive/callback`;

  const emAndamento = new Set();
  let sincronizandoLote = false;
  let timerLimpeza = null;

  function lerConfig() {
    const raw = lerJsonSeguro(arqConfig, {});
    const diasLimpar = raw?.limparLocalAposDias !== undefined ? Number(raw.limparLocalAposDias) : CONFIG_DRIVE_PADRAO.limparLocalAposDias;
    return {
      ...CONFIG_DRIVE_PADRAO,
      ...(raw && typeof raw === 'object' ? raw : {}),
      ativo: raw?.ativo !== undefined ? Boolean(raw.ativo) : CONFIG_DRIVE_PADRAO.ativo,
      organizarPorEstilo: raw?.organizarPorEstilo !== undefined ? Boolean(raw.organizarPorEstilo) : true,
      enviarRoteiroELegenda: raw?.enviarRoteiroELegenda !== undefined ? Boolean(raw.enviarRoteiroELegenda) : true,
      limparLocalAposDias: Number.isFinite(diasLimpar) ? Math.max(0, Math.min(365, Math.round(diasLimpar))) : 14,
      pastaRaiz: limparNomePasta(raw?.pastaRaiz, CONFIG_DRIVE_PADRAO.pastaRaiz),
      pastaVideos: limparNomePasta(raw?.pastaVideos, CONFIG_DRIVE_PADRAO.pastaVideos),
      pastaCarrosseis: limparNomePasta(raw?.pastaCarrosseis, CONFIG_DRIVE_PADRAO.pastaCarrosseis),
      pastaCriativos: limparNomePasta(raw?.pastaCriativos, CONFIG_DRIVE_PADRAO.pastaCriativos),
      folderCache: raw?.folderCache && typeof raw.folderCache === 'object' ? raw.folderCache : {},
    };
  }
  function gravarConfig(cfg) { gravarJsonAtomico(arqConfig, cfg); return cfg; }

  function lerHistorico() {
    const raw = lerJsonSeguro(arqHist, []);
    return Array.isArray(raw) ? raw : [];
  }
  function gravarHistorico(lista) {
    const limpo = (Array.isArray(lista) ? lista : []).slice(-MAX_HISTORICO);
    gravarJsonAtomico(arqHist, limpo);
    return limpo;
  }

  async function lerCredenciais() {
    const clientId = String((await vault.ler('client-id').catch(() => '')) || '').trim();
    const clientSecret = String((await vault.ler('client-secret').catch(() => '')) || '').trim();
    return { clientId, clientSecret, ok: Boolean(clientId && clientSecret) };
  }

  async function estaConectado() {
    const refresh = String((await vault.ler('refresh-token').catch(() => '')) || '').trim();
    return Boolean(refresh);
  }

  async function obterAccessToken() {
    const cached = String((await vault.ler('access-token').catch(() => '')) || '').trim();
    const exp = Number((await vault.ler('access-exp').catch(() => '0')) || 0);
    if (cached && exp > Date.now() + 60_000) return cached;

    const creds = await lerCredenciais();
    const refreshToken = String((await vault.ler('refresh-token').catch(() => '')) || '').trim();
    if (!creds.ok || !refreshToken) {
      throw new Error('Google Drive não conectado. Salve as credenciais e autorize o acesso.');
    }
    const toks = await oauthCli.renovar({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      refreshToken,
    });
    const novoToken = String(toks.access_token || '').trim();
    if (!novoToken) throw new Error('Google não devolveu access_token ao renovar o Drive.');
    const expMs = Date.now() + Math.max(300, Number(toks.expires_in) || 3600) * 1000;
    await vault.gravar('access-token', novoToken);
    await vault.gravar('access-exp', String(expMs));
    return novoToken;
  }

  async function driveJson(accessToken, url, init = {}) {
    const r = await fetchImpl(url, {
      signal: AbortSignal.timeout(20_000),
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });
    const txt = await r.text().catch(() => '');
    let data = {};
    try { data = txt ? JSON.parse(txt) : {}; } catch { data = {}; }
    if (!r.ok) {
      const det = data?.error?.message || data?.error || '';
      const err = new Error(`Google Drive HTTP ${r.status}${det ? ': ' + String(det).slice(0, 180) : '.'}`);
      err.status = r.status;
      throw err;
    }
    return data;
  }

  async function buscarArquivoId(accessToken, nome, parentId, { apenasPasta = false } = {}) {
    const partes = [
      `name='${escDriveQuery(nome)}'`,
      `trashed=false`,
      parentId ? `'${escDriveQuery(parentId)}' in parents` : `'root' in parents`,
    ];
    if (apenasPasta) partes.push(`mimeType='application/vnd.google-apps.folder'`);
    const q = encodeURIComponent(partes.join(' and '));
    const d = await driveJson(accessToken, `${DRIVE_API}/files?q=${q}&fields=files(id,name)&pageSize=5&spaces=drive`);
    return d?.files?.[0]?.id || null;
  }

  async function garantirPasta(accessToken, nome, parentId, cfg) {
    const cacheKey = `${parentId || 'root'}::${nome}`;
    if (cfg.folderCache?.[cacheKey]) return cfg.folderCache[cacheKey];

    const existente = await buscarArquivoId(accessToken, nome, parentId, { apenasPasta: true });
    if (existente) {
      cfg.folderCache[cacheKey] = existente;
      gravarConfig(cfg);
      return existente;
    }

    const body = {
      name: nome,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    };
    const criada = await driveJson(accessToken, `${DRIVE_API}/files?fields=id,name`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!criada?.id) throw new Error(`Não consegui criar a pasta "${nome}" no Google Drive.`);
    cfg.folderCache[cacheKey] = criada.id;
    gravarConfig(cfg);
    return criada.id;
  }

  async function garantirCaminho(accessToken, segmentos, cfg) {
    let parentId = null;
    for (const seg of segmentos) {
      parentId = await garantirPasta(accessToken, seg, parentId, cfg);
    }
    return {
      folderId: parentId,
      webViewLink: `https://drive.google.com/drive/folders/${parentId}`,
    };
  }

  async function enviarArquivoResumable(accessToken, { nome, mimeType, parentId, filePath, textoConteudo }) {
    const existenteId = await buscarArquivoId(accessToken, nome, parentId, { apenasPasta: false });
    const isText = textoConteudo !== undefined && textoConteudo !== null;
    const buffer = isText ? Buffer.from(String(textoConteudo), 'utf8') : null;
    const size = isText ? buffer.length : fs.statSync(filePath).size;

    const meta = existenteId ? { name: nome } : { name: nome, parents: [parentId] };
    const initUrl = existenteId
      ? `${DRIVE_UPLOAD}/files/${encodeURIComponent(existenteId)}?uploadType=resumable&fields=id,name,webViewLink`
      : `${DRIVE_UPLOAD}/files?uploadType=resumable&fields=id,name,webViewLink`;

    const initRes = await fetchImpl(initUrl, {
      method: existenteId ? 'PATCH' : 'POST',
      signal: AbortSignal.timeout(20_000),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify(meta),
    });
    if (!initRes.ok) {
      const txt = await initRes.text().catch(() => '');
      throw new Error(`Google Drive recusou início do upload (${initRes.status}): ${txt.slice(0, 140)}`);
    }
    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) throw new Error('Google Drive não retornou URL de upload resumable.');

    const usarStream = !isText && size > STREAM_THRESHOLD_BYTES;
    const body = isText
      ? buffer
      : (usarStream ? Readable.toWeb(fs.createReadStream(filePath)) : fs.readFileSync(filePath));

    const putRes = await fetchImpl(uploadUrl, {
      method: 'PUT',
      signal: AbortSignal.timeout(10 * 60_000),
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(size),
      },
      body,
      ...(usarStream ? { duplex: 'half' } : {}),
    });
    const outTxt = await putRes.text().catch(() => '');
    let out = {};
    try { out = outTxt ? JSON.parse(outTxt) : {}; } catch { out = {}; }
    if (!putRes.ok) {
      const det = out?.error?.message || outTxt;
      throw new Error(`Falha ao enviar "${nome}" para o Drive (${putRes.status}): ${String(det).slice(0, 160)}`);
    }
    return {
      id: out.id || existenteId || '',
      name: out.name || nome,
      webViewLink: out.webViewLink || '',
      atualizado: Boolean(existenteId),
    };
  }

  async function sincronizarProjeto(projetoId, { origem = 'manual', forcar = false } = {}) {
    const id = String(projetoId || '').trim();
    if (!id) throw new Error('Projeto inválido para backup no Drive.');
    if (emAndamento.has(id)) return { ok: false, pulado: true, motivo: 'Backup deste projeto já está em andamento.' };

    const hist = lerHistorico();
    if (!forcar && hist.some((h) => h.projetoId === id && h.status === 'enviado')) {
      return { ok: true, pulado: true, motivo: 'Projeto já enviado ao Google Drive.' };
    }

    const pasta = pastaDoProjeto(id);
    if (!pasta || !fs.existsSync(pasta)) throw new Error('Pasta do projeto não encontrada.');
    const ped = lerJsonSeguro(path.join(pasta, 'pedido.json'), { id });
    const cfg = lerConfig();
    const coleta = coletarArquivosBackup(pasta, ped, cfg);
    if (!coleta || !coleta.arquivos.length) {
      throw new Error('Projeto ainda não tem vídeo ou carrossel pronto para backup.');
    }

    emAndamento.add(id);
    const destino = resolverDestinoDrive(ped, coleta.tipoMidia, cfg);
    const agoraIso = new Date().toISOString();
    try {
      const accessToken = await obterAccessToken();
      let pastaRes = destino.driveFolderId
        ? {
          folderId: destino.driveFolderId,
          webViewLink: `https://drive.google.com/drive/folders/${destino.driveFolderId}`,
        }
        : null;
      if (!pastaRes) {
        try {
          pastaRes = await garantirCaminho(accessToken, destino.caminho, cfg);
        } catch (e) {
          if (e.status === 404) {
            cfg.folderCache = {};
            gravarConfig(cfg);
            pastaRes = await garantirCaminho(accessToken, destino.caminho, cfg);
          } else {
            throw e;
          }
        }
      }

      const enviados = [];
      let tentouRecriarPasta = false;
      for (const arq of coleta.arquivos) {
        try {
          const up = await enviarArquivoResumable(accessToken, { ...arq, parentId: pastaRes.folderId });
          enviados.push(up.name);
        } catch (e) {
          if (e.status === 404 && !tentouRecriarPasta) {
            tentouRecriarPasta = true;
            cfg.folderCache = {};
            gravarConfig(cfg);
            pastaRes = await garantirCaminho(accessToken, destino.caminho, cfg);
            const up = await enviarArquivoResumable(accessToken, { ...arq, parentId: pastaRes.folderId });
            enviados.push(up.name);
          } else {
            throw e;
          }
        }
      }

      const reg = {
        id: `gd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        projetoId: id,
        titulo: String(ped.titulo || id).slice(0, 90),
        tipoMidia: destino.tipoMidia,
        estilo: destino.estilo,
        pastaDestino: destino.caminho.join(' / '),
        driveFolderId: pastaRes.folderId,
        driveFolderUrl: pastaRes.webViewLink,
        arquivosEnviados: enviados,
        origem,
        status: 'enviado',
        erro: null,
        criadoEm: agoraIso,
      };
      const novoHist = lerHistorico().filter((h) => !(h.projetoId === id && h.status === 'erro'));
      novoHist.push(reg);
      gravarHistorico(novoHist);
      log(`[gdrive] ${id} enviado -> ${reg.pastaDestino} (${enviados.length} arquivo(s))`);
      return { ok: true, registro: reg };
    } catch (e) {
      const reg = {
        id: `gd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        projetoId: id,
        titulo: String(ped.titulo || id).slice(0, 90),
        tipoMidia: destino.tipoMidia,
        estilo: destino.estilo,
        pastaDestino: destino.caminho.join(' / '),
        driveFolderId: '',
        driveFolderUrl: '',
        arquivosEnviados: [],
        origem,
        status: 'erro',
        erro: String(e.message || 'erro').slice(0, 220),
        criadoEm: agoraIso,
      };
      const novoHist = lerHistorico();
      novoHist.push(reg);
      gravarHistorico(novoHist);
      log(`[gdrive] erro ao enviar ${id}: ${reg.erro}`);
      return { ok: false, motivo: reg.erro, registro: reg };
    } finally {
      emAndamento.delete(id);
    }
  }

  async function sincronizarTodosProntos({ forcar = false } = {}) {
    if (sincronizandoLote) return { ok: false, motivo: 'Já existe uma sincronização em andamento.' };
    sincronizandoLote = true;
    try {
      const lista = await listarProjetos();
      let enviados = 0;
      let pulados = 0;
      let erros = 0;
      const itens = [];
      for (const p of lista) {
        const pasta = pastaDoProjeto(p.id);
        if (!pasta || !fs.existsSync(pasta)) continue;
        const ped = lerJsonSeguro(path.join(pasta, 'pedido.json'), { id: p.id });
        const coleta = coletarArquivosBackup(pasta, ped, lerConfig());
        if (!coleta) continue;
        const r = await sincronizarProjeto(p.id, { origem: 'lote', forcar });
        if (r.pulado) pulados += 1;
        else if (r.ok) enviados += 1;
        else erros += 1;
        itens.push({ projetoId: p.id, ok: r.ok, pulado: Boolean(r.pulado), motivo: r.motivo || null });
      }
      return { ok: erros === 0, enviados, pulados, erros, itens };
    } finally {
      sincronizandoLote = false;
    }
  }

  async function aoTerminarProjeto(id, e, { etapa = () => {} } = {}) {
    if (!e || e.status !== 'pronto') return;
    const cfg = lerConfig();
    if (!cfg.ativo) return;
    if (!(await estaConectado())) return;
    const r = await sincronizarProjeto(id, { origem: 'auto', forcar: false });
    if (r.ok && !r.pulado) {
      etapa(`☁️ Backup salvo no Google Drive (${r.registro.pastaDestino})`);
    } else if (!r.ok) {
      etapa(`⚠️ Falha no backup do Google Drive: ${r.motivo}`);
    }
  }

  function limparProjetosAntigosConfirmados({ dias, projetosEmUso = null, agoraMs = Date.now() } = {}) {
    const cfg = lerConfig();
    const limiteDias = dias !== undefined ? Math.max(0, Math.min(365, Math.round(Number(dias) || 0))) : cfg.limparLocalAposDias;
    if (!limiteDias) return { ok: true, projetosLimpos: 0, arquivosRemovidos: 0, bytesLiberados: 0, dias: 0 };
    const corteMs = agoraMs - limiteDias * 86_400_000;
    const emUso = projetosEmUso instanceof Set ? projetosEmUso : (obterProjetosEmUso() || new Set());
    const hist = lerHistorico();
    const confirmados = new Map();
    for (const h of hist) {
      if (h?.status === 'enviado' && h?.projetoId && (h.driveFolderUrl || h.driveFolderId)) {
        confirmados.set(h.projetoId, h);
      }
    }
    const EXT_MIDIA_PESADA = new Set(['.mp4', '.mov', '.mkv', '.webm', '.wav', '.mp3']);
    const EXT_SLIDE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    let projetosLimpos = 0;
    let arquivosRemovidos = 0;
    let bytesLiberados = 0;

    for (const [projetoId, reg] of confirmados.entries()) {
      if (emUso.has(projetoId)) continue;
      const pasta = pastaDoProjeto(projetoId);
      if (!pasta || !fs.existsSync(pasta)) continue;
      const regTs = Date.parse(reg.criadoEm || '') || 0;
      const stPasta = fs.statSync(pasta);
      const refTs = Math.max(regTs, stPasta.mtimeMs || 0);
      if (regTs > corteMs || stPasta.mtimeMs > corteMs || !refTs) continue;

      let removidosAqui = 0;
      let bytesAqui = 0;
      for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
        if (!e.isFile()) continue;
        const ext = path.extname(e.name).toLowerCase();
        if (!EXT_MIDIA_PESADA.has(ext)) continue;
        const full = path.join(pasta, e.name);
        try {
          const st = fs.statSync(full);
          fs.unlinkSync(full);
          removidosAqui += 1;
          bytesAqui += st.size || 0;
        } catch {}
      }
      const pastaCar = path.join(pasta, 'carrossel');
      if (fs.existsSync(pastaCar)) {
        for (const e of fs.readdirSync(pastaCar, { withFileTypes: true })) {
          if (!e.isFile()) continue;
          const ext = path.extname(e.name).toLowerCase();
          if (!EXT_SLIDE.has(ext)) continue;
          const full = path.join(pastaCar, e.name);
          try {
            const st = fs.statSync(full);
            fs.unlinkSync(full);
            removidosAqui += 1;
            bytesAqui += st.size || 0;
          } catch {}
        }
      }
      if (removidosAqui > 0) {
        projetosLimpos += 1;
        arquivosRemovidos += removidosAqui;
        bytesLiberados += bytesAqui;
        try {
          fs.writeFileSync(path.join(pasta, 'drive-backup.json'), JSON.stringify({
            projetoId,
            driveFolderUrl: reg.driveFolderUrl || null,
            pastaDestino: reg.pastaDestino || '',
            limpoEm: new Date(agoraMs).toISOString(),
            arquivosRemovidos: removidosAqui,
            bytesLiberados: bytesAqui,
          }, null, 2), 'utf8');
        } catch {}
      }
    }
    if (projetosLimpos > 0) {
      log(`[gdrive] higiene local: ${projetosLimpos} projeto(s), ${arquivosRemovidos} arquivo(s), ${(bytesLiberados / (1024 * 1024)).toFixed(1)} MB liberados`);
    }
    return { ok: true, projetosLimpos, arquivosRemovidos, bytesLiberados, dias: limiteDias };
  }

  function iniciarLimpezaPeriodica() {
    if (timerLimpeza) return;
    timerLimpeza = setInterval(() => {
      try {
        const cfg = lerConfig();
        if (cfg.limparLocalAposDias > 0) limparProjetosAntigosConfirmados({ dias: cfg.limparLocalAposDias });
      } catch (e) {
        log(`[gdrive] limpeza periódica falhou: ${e.message}`);
      }
    }, 6 * 3600_000);
    if (typeof timerLimpeza.unref === 'function') timerLimpeza.unref();
  }

  async function resumoOperacional() {
    const cfg = lerConfig();
    const conectado = await estaConectado();
    const hist = lerHistorico();
    const enviados = hist.filter((h) => h.status === 'enviado');
    const erros = hist.filter((h) => h.status === 'erro');
    const ult = hist.length ? hist[hist.length - 1] : null;
    return {
      conectado,
      ativo: cfg.ativo,
      contaEmail: cfg.contaEmail || '',
      organizarPorEstilo: cfg.organizarPorEstilo,
      totalEnviados: enviados.length,
      totalErros: erros.length,
      ultimoEnvio: ult ? { projetoId: ult.projetoId, status: ult.status, pastaDestino: ult.pastaDestino, criadoEm: ult.criadoEm } : null,
    };
  }

  async function concluirLogin({ state, code, erro }) {
    if (erro) throw new Error(erro === 'access_denied' ? 'Você cancelou a autorização no Google.' : `Google devolveu erro: ${erro}`);
    const salvo = fluxosPkce.tirar(state);
    if (!salvo) throw new Error('Sessão de login expirada ou inválida. Clique em Conectar novamente.');
    if (!code) throw new Error('Código OAuth ausente no retorno do Google.');
    const creds = await lerCredenciais();
    if (!creds.ok) throw new Error('Credenciais do Google Drive não encontradas no cofre.');

    const toks = await oauthCli.trocarCodigo({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      code,
      verificador: salvo.pkce.verificador,
      redirectUri,
    });
    const accessToken = String(toks.access_token || '').trim();
    const refreshToken = String(toks.refresh_token || '').trim() || String((await vault.ler('refresh-token').catch(() => '')) || '').trim();
    if (!accessToken || !refreshToken) {
      throw new Error('O Google não retornou refresh_token. Remova o acesso anterior na sua conta Google e conecte de novo.');
    }
    const expMs = Date.now() + Math.max(300, Number(toks.expires_in) || 3600) * 1000;
    await vault.gravar('refresh-token', refreshToken);
    await vault.gravar('access-token', accessToken);
    await vault.gravar('access-exp', String(expMs));

    const cfg = lerConfig();
    try {
      const about = await driveJson(accessToken, `${DRIVE_API}/about?fields=user(displayName,emailAddress)`);
      cfg.contaEmail = String(about?.user?.emailAddress || '').trim();
      cfg.contaNome = String(about?.user?.displayName || '').trim();
    } catch {}
    gravarConfig(cfg);
    log(`[gdrive] conta conectada (${cfg.contaEmail || 'sem email'})`);
    return { email: cfg.contaEmail, nome: cfg.contaNome };
  }

  async function rotas(req, res, rota, _url, { json, lerCorpo }) {
    if (rota === '/oauth/drive/callback' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      try {
        const u = _url || new URL(req.url, `http://127.0.0.1:${porta}`);
        const c = await concluirLogin({
          state: u.searchParams.get('state'),
          code: u.searchParams.get('code'),
          erro: u.searchParams.get('error'),
        });
        res.end(paginaRetornoDrive(true, 'Google Drive conectado!', `<b>${escHtml(c.email || c.nome || 'Conta Google')}</b> pronta para receber backups automáticos.`));
      } catch (e) {
        res.end(paginaRetornoDrive(false, 'Não deu para conectar o Drive', escHtml(e.message)));
      }
      return true;
    }

    if (!rota.startsWith('/api/gdrive/')) return false;
    const corpo = async () => JSON.parse((await lerCorpo(req, 100_000)) || '{}');
    try {
      if (rota === '/api/gdrive/status' && req.method === 'GET') {
        const creds = await lerCredenciais();
        const conectado = await estaConectado();
        const cfg = lerConfig();
        const hist = lerHistorico();
        json(res, 200, {
          temCredenciais: creds.ok,
          clientIdFim: creds.clientId ? `…${creds.clientId.slice(-16)}` : null,
          conectado,
          contaEmail: cfg.contaEmail || '',
          contaNome: cfg.contaNome || '',
          redirectUri,
          escopo: DRIVE_SCOPE,
          config: {
            ativo: cfg.ativo,
            pastaRaiz: cfg.pastaRaiz,
            pastaVideos: cfg.pastaVideos,
            pastaCarrosseis: cfg.pastaCarrosseis,
            organizarPorEstilo: cfg.organizarPorEstilo,
            enviarRoteiroELegenda: cfg.enviarRoteiroELegenda,
            limparLocalAposDias: cfg.limparLocalAposDias,
          },
          totalEnviados: hist.filter((h) => h.status === 'enviado').length,
          totalErros: hist.filter((h) => h.status === 'erro').length,
          sincronizando: sincronizandoLote || emAndamento.size > 0,
          historico: [...hist].reverse().slice(0, 30),
        }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/gdrive/credenciais' && req.method === 'POST') {
        const d = await corpo();
        const clientId = String(d.clientId || '').trim();
        const clientSecret = String(d.clientSecret || '').trim();
        if (!clientId || !clientSecret) {
          json(res, 400, { erro: 'Informe o Client ID e o Client Secret do Google Cloud.' });
          return true;
        }
        await vault.gravar('client-id', clientId);
        await vault.gravar('client-secret', clientSecret);
        log('[gdrive] credenciais OAuth salvas no cofre');
        json(res, 200, { ok: true, temCredenciais: true }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/gdrive/conectar' && req.method === 'POST') {
        const creds = await lerCredenciais();
        if (!creds.ok) {
          json(res, 400, { erro: 'Salve primeiro o Client ID e o Client Secret do Google Cloud.' });
          return true;
        }
        const { state, pkce } = fluxosPkce.novo({ area: 'gdrive' });
        const url = urlDeLogin({
          clientId: creds.clientId,
          redirectUri,
          escopos: [DRIVE_SCOPE],
          state,
          desafio: pkce.desafio,
        });
        json(res, 200, { url, redirectUri }, { 'Cache-Control': 'no-store' });
        return true;
      }

      if (rota === '/api/gdrive/desconectar' && req.method === 'DELETE') {
        const d = await corpo().catch(() => ({}));
        const rt = String((await vault.ler('refresh-token').catch(() => '')) || '').trim();
        if (rt) await oauthCli.revogar(rt).catch(() => false);
        await vault.apagar('refresh-token').catch(() => {});
        await vault.apagar('access-token').catch(() => {});
        await vault.apagar('access-exp').catch(() => {});
        if (d.apagarCredenciais) {
          await vault.apagar('client-id').catch(() => {});
          await vault.apagar('client-secret').catch(() => {});
        }
        const cfg = lerConfig();
        cfg.contaEmail = '';
        cfg.contaNome = '';
        cfg.folderCache = {};
        gravarConfig(cfg);
        json(res, 200, { ok: true });
        return true;
      }

      if (rota === '/api/gdrive/config' && req.method === 'POST') {
        const d = await corpo();
        const atual = lerConfig();
        const next = { ...atual };
        let limparCache = false;
        if (d.ativo !== undefined) next.ativo = Boolean(d.ativo);
        if (d.organizarPorEstilo !== undefined) next.organizarPorEstilo = Boolean(d.organizarPorEstilo);
        if (d.enviarRoteiroELegenda !== undefined) next.enviarRoteiroELegenda = Boolean(d.enviarRoteiroELegenda);
        if (d.limparLocalAposDias !== undefined) {
          const n = Math.round(Number(d.limparLocalAposDias));
          next.limparLocalAposDias = Number.isFinite(n) ? Math.max(0, Math.min(365, n)) : 14;
        }
        for (const campo of ['pastaRaiz', 'pastaVideos', 'pastaCarrosseis']) {
          if (d[campo] !== undefined) {
            const val = limparNomePasta(d[campo], CONFIG_DRIVE_PADRAO[campo]);
            if (val !== atual[campo]) limparCache = true;
            next[campo] = val;
          }
        }
        if (limparCache) next.folderCache = {};
        gravarConfig(next);
        json(res, 200, {
          ok: true,
          config: {
            ativo: next.ativo,
            pastaRaiz: next.pastaRaiz,
            pastaVideos: next.pastaVideos,
            pastaCarrosseis: next.pastaCarrosseis,
            organizarPorEstilo: next.organizarPorEstilo,
            enviarRoteiroELegenda: next.enviarRoteiroELegenda,
            limparLocalAposDias: next.limparLocalAposDias,
          },
        });
        return true;
      }

      if (rota === '/api/gdrive/limpar-antigos' && req.method === 'POST') {
        const d = await corpo().catch(() => ({}));
        const out = limparProjetosAntigosConfirmados({ dias: d.dias });
        json(res, 200, out);
        return true;
      }

      if (rota === '/api/gdrive/sincronizar' && req.method === 'POST') {
        const d = await corpo();
        if (d.projetoId) {
          const out = await sincronizarProjeto(d.projetoId, { origem: 'manual', forcar: Boolean(d.forcar) });
          json(res, out.ok ? 200 : 400, out);
        } else {
          const out = await sincronizarTodosProntos({ forcar: Boolean(d.forcar) });
          json(res, 200, out);
        }
        return true;
      }

      return false;
    } catch (e) {
      json(res, 400, { erro: e.message });
      return true;
    }
  }

  async function enviarMateriaisCriativo({ nomeCriativo, driveFolderId = '', arquivos = [] } = {}) {
    if (!(await estaConectado())) {
      return { ok: false, conectado: false, motivo: 'Google Drive não conectado.' };
    }
    const cfg = lerConfig();
    const nomeLimpo = limparNomePasta(nomeCriativo, 'Criativo');
    const caminhoCriativo = [cfg.pastaRaiz, cfg.pastaCriativos || 'Criativos', nomeLimpo];
    const accessToken = await obterAccessToken();

    let pastaCriativo = driveFolderId
      ? {
        folderId: String(driveFolderId),
        webViewLink: `https://drive.google.com/drive/folders/${driveFolderId}`,
      }
      : null;

    if (!pastaCriativo) {
      try {
        pastaCriativo = await garantirCaminho(accessToken, caminhoCriativo, cfg);
      } catch (e) {
        if (e.status === 404) {
          cfg.folderCache = {};
          gravarConfig(cfg);
          pastaCriativo = await garantirCaminho(accessToken, caminhoCriativo, cfg);
        } else {
          throw e;
        }
      }
    }

    let materiaisFolderId;
    try {
      materiaisFolderId = await garantirPasta(accessToken, 'Materiais', pastaCriativo.folderId, cfg);
    } catch (e) {
      if (e.status === 404) {
        cfg.folderCache = {};
        gravarConfig(cfg);
        pastaCriativo = await garantirCaminho(accessToken, caminhoCriativo, cfg);
        materiaisFolderId = await garantirPasta(accessToken, 'Materiais', pastaCriativo.folderId, cfg);
      } else {
        throw e;
      }
    }

    const enviados = [];
    for (const arq of (Array.isArray(arquivos) ? arquivos : [])) {
      if (!arq || !arq.nome) continue;
      if (arq.textoConteudo === undefined && (!arq.filePath || !fs.existsSync(arq.filePath))) continue;
      const ext = path.extname(arq.nome).toLowerCase();
      const mimeType = arq.mimeType || MIME_POR_EXT[ext] || 'application/octet-stream';
      const up = await enviarArquivoResumable(accessToken, {
        ...arq,
        mimeType,
        parentId: materiaisFolderId,
      });
      enviados.push(up.name);
    }

    log(`[gdrive] materiais criativo "${nomeLimpo}" -> ${caminhoCriativo.join(' / ')}/Materiais (${enviados.length} arquivo(s))`);
    return {
      ok: true,
      conectado: true,
      pastaNome: nomeLimpo,
      pastaDestino: caminhoCriativo.join(' / '),
      driveFolderId: pastaCriativo.folderId,
      driveFolderUrl: pastaCriativo.webViewLink,
      materiaisFolderId,
      arquivosEnviados: enviados,
    };
  }

  return {
    rotas,
    concluirLogin,
    estaConectado,
    enviarMateriaisCriativo,
    sincronizarProjeto,
    sincronizarTodosProntos,
    aoTerminarProjeto,
    limparProjetosAntigosConfirmados,
    iniciarLimpezaPeriodica,
    resumoOperacional,
    lerConfig,
    gravarConfig,
    lerHistorico,
  };
}
