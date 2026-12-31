// VolktraEditor — servidor da interface gráfica (sem dependências, só Node).
// Uso: node interface\servidor.mjs   → abre em http://localhost:4600
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec, spawn, spawnSync } from 'node:child_process';
import { ffmpeg, idLivre } from '../motor/dependencias.mjs';
import { listarFontes, lerNomes, registrar, baixarGoogle, PASTA_FONTES, FONTE_PADRAO } from '../motor/fontes.mjs';
import { aprimorarVoz } from '../motor/voz.mjs';
import { nomesNoRoteiro, idDe } from '../motor/personagens.mjs';
import { lerBiblioteca, importarSom, atualizarSom, tirarDoCatalogo, PASTA_SONS, EXT_AUDIO as EXT_SONS, LIMITES as LIMITES_SONS } from '../motor/sons.mjs';
import { EFEITOS } from '../motor/efeitos.mjs';
import { MUSICAS as MUSICAS_PROGRAMA } from '../motor/musica.mjs';
import { TEMAS, TEMA_PADRAO, limparTema } from '../motor/temas.mjs';
import { criarEditor } from './edicao-claude.mjs';
import {
  escolha as escolhaClaude,
  salvarEscolha as salvarEscolhaClaude,
  infoIA,
  usoIA,
  nomeIA,
  temChaveProvedor,
  temCatalogoProvedor,
  atualizarCatalogoProvedor,
} from './ias.mjs';
import { gerarRoteiro, perguntarClaude } from './roteiro-claude.mjs';
import { criarFabrica } from './fabrica.mjs';
import { criarInstagram } from './instagram.mjs';
import { criarRadarCron } from './radar-cron.mjs';
import { criarGDrive } from './gdrive.mjs';
import { criarZipBuffer } from './zip-simples.mjs';
import { promptEstilo, modeloDoEstilo } from './biblioteca.mjs';
import { pathToFileURL } from 'node:url';
import { criarModuloYouTube, SESSAO, hostLocal } from './youtube/rotas.mjs';
import {
  criarOidc,
  SESSION_COOKIE as OIDC_SESSION_COOKIE,
  STATE_COOKIE as OIDC_STATE_COOKIE,
  parseCookies as parseOidcCookies,
  isHttpsRequest,
  formatCookie,
  renderLoginGateHtml,
} from './oidc.mjs';
import { abrirJanela, abrirNoNavegadorPadrao, criarVigia, garantirIcone, PASTA_APP } from './janela.mjs';
import { info as infoDoLink, baixar as baixarLink, segundos } from '../motor/ytdlp.mjs';
import { normalizarLayout } from '../motor/layout.mjs';
import { criarAoVivo } from './aovivo.mjs';
import { criarRevisao } from './revisao.mjs';
import { criarRotasAnimado } from './animado-rotas.mjs';
import { rotasMarcas, noPedido } from './marcas.mjs';
import { criarPerfis, aplicarNoPedido, lerPerfil, acrescentarRegra, guardarModelo } from './perfis.mjs';
import { criarEditorTela } from './editor-tela.mjs';
import { criarEditorCenas } from './editor-cenas.mjs';
import { criarMidia } from './midia.mjs';
import { criarImagemIA } from './imagem-ia.mjs';
import { criarRecorte } from './recorte.mjs';
import { criarGerarVoz } from './gerar-voz.mjs';
import { criarCenasUsuario } from './cenas-usuario.mjs';
import { criarAtualizacoes } from './atualizacoes.mjs';
import { criarSaude } from './saude.mjs';
import { criarContasIA } from './contas-ia.mjs';
import { temPremium, infoKit, PASTA_PREMIUM, sincronizarFontes, listarJsonKit, lerJsonKit } from '../motor/premium.mjs';
import { criarLimpeza } from './limpeza.mjs';
import { duracaoDe } from './duracoes.mjs';
import { miniatura, fonteDaMiniatura } from './miniaturas.mjs';
import { marcarFoco, avisosLigados, ligarAvisos } from './avisos-windows.mjs';
import { voltarPendentes } from './reserva.mjs';
import { PASTA_ESTILOS, LIMITE_ZIP, instalarPacote, listarPacotes, pacoteDoEstilo, marcaPacotes } from '../motor/estilos.mjs';
import { receberArquivo, nomesDoPedido, nomeLivre, chegou, faltam, anotar, subDoTipo } from './envio.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');          // pasta principal do VolktraEditor

// ---------- abrir como PROGRAMA ----------
//   --janela   (o .bat/atalho usa): o servidor roda escondido (sem a janela preta), abre a janela do app e fecha junto com ela
//   --console  com --janela: mostra o registro no console (para ver erros)
//   --navegador abre numa aba do navegador padrão (como era antes) · --sem-navegador não abre nada (testes)
const ARGS = process.argv.slice(2);
const MODO_JANELA = ARGS.includes('--janela');
if (MODO_JANELA && !ARGS.includes('--filho') && !ARGS.includes('--console')) {
  fs.mkdirSync(PASTA_APP, { recursive: true });
  const arqLog = path.join(PASTA_APP, 'servidor.log');
  try { if (fs.statSync(arqLog).size > 5_000_000) fs.truncateSync(arqLog, 0); } catch {}
  const fd = fs.openSync(arqLog, 'a');
  fs.writeSync(fd, `\n===== ${new Date().toLocaleString('pt-BR')} =====\n`);
  const filho = spawn(process.execPath, [fileURLToPath(import.meta.url), ...ARGS, '--filho'], { detached: true, windowsHide: true, stdio: ['ignore', fd, fd], cwd: process.cwd() });
  filho.unref();
  const porta = Number(process.env.PORTA || 4600);
  // espera o servidor escondido responder (ou outro VolktraEditor que já estava aberto) e fecha este console
  for (let i = 0; i < 80; i++) {
    await new Promise((ok) => setTimeout(ok, 500));
    try { if ((await fetch(`http://127.0.0.1:${porta}/api/info`)).ok) process.exit(0); } catch {}
    if (filho.exitCode === 0) process.exit(0); // o endereço já era de outro VolktraEditor (ou da oficina, no meio de um conserto)
    if (filho.exitCode !== null) break;
  }
  console.log('\n  O VolktraEditor não conseguiu abrir. Últimas linhas do registro (' + arqLog + '):\n');
  try { console.log(fs.readFileSync(arqLog, 'utf8').split('\n').slice(-25).join('\n')); } catch {}
  process.exit(1);
}
const PROJETOS = path.join(RAIZ, 'projetos');   // todos os vídeos (video-*) e narrações (voz-*) do usuário
fs.mkdirSync(PROJETOS, { recursive: true });
// botão "Editar agora" (chama o Claude Code). O que conta como "pronto" depende do tipo do pedido (cortes, carrossel...)
let aoVivo = null; // criado logo abaixo do editor (live ao vivo nos Cortes: interface\aovivo.mjs)
let instagram = null; // criado abaixo (publicação e agendamento Instagram via Zernio)
let radar = null; // criado abaixo (Radar de alto engajamento + Cron Job automático)
let gdrive = null; // criado abaixo (backup automático no Google Drive por estilo e carrossel)
let youtube = null; // criado abaixo (YouTube API oficial + fila de upload Shorts)

async function aoTerminarProjetoYouTube(id, e, { etapa = () => {} } = {}) {
  if (!e || e.status !== 'pronto') return;
  const pasta = pastaDoProjeto(id);
  if (!pasta) return;
  const ped = lerJsonSeguro(path.join(pasta, 'pedido.json'), null);
  const ytAuto = Boolean(ped?.youtubeAuto || radar?.lerConfig?.()?.youtubeUploadAutomatico);
  if (!ytAuto) return;
  const videoArq = path.join(pasta, 'video_editado.mp4');
  if (!fs.existsSync(videoArq)) return;
  const ctx = youtube?.contexto?.();
  if (!ctx?.servico || !ctx?.uploads) return;
  const conexoes = ctx.servico.listarConexoes().filter((c) => c.status === 'ok');
  if (!conexoes.length) {
    etapa('▶️ YouTube Shorts: nenhum canal conectado.');
    return;
  }
  const canal = conexoes[0];
  const brief = lerJsonSeguro(path.join(pasta, 'fabrica-brief.json'), {}) || {};
  const tituloBase = String(ped?.titulo || id).trim();
  const titulo = (ped?.orientacao !== 'horizontal' && !/#shorts/i.test(tituloBase))
    ? `${tituloBase.slice(0, 91)} #Shorts`
    : tituloBase.slice(0, 100);
  const descricao = String(brief.legendaInstagram || ped?.roteiro || tituloBase).slice(0, 4800);
  const publicacao = ['privado', 'naoListado', 'publico', 'agendar'].includes(ped?.youtubePublicacao) ? ped.youtubePublicacao : 'privado';
  const ids = ctx.uploads.adicionar([videoArq], {
    conexaoId: canal.id,
    projetos: { [videoArq]: { titulo, pasta, orientacao: ped?.orientacao || 'vertical' } },
  });
  const uid = ids[0];
  if (!uid) return;
  ctx.uploads.atualizar(uid, { titulo, descricao, paraCriancas: false, publicacao });
  const thumb = path.join(pasta, 'thumb.jpg');
  if (fs.existsSync(thumb)) await ctx.uploads.definirThumb(uid, thumb).catch(() => {});
  if (Array.isArray(canal.permissoes) && canal.permissoes.includes('upload')) {
    ctx.uploads.enfileirar(uid);
    etapa(`▶️ Enfileirado no YouTube Shorts (${canal.titulo || 'canal'}) como ${publicacao}`);
  } else {
    etapa('▶️ YouTube Shorts salvo como rascunho (libere permissão de Upload em YouTube → Conexões)');
  }
}

const editor = criarEditor(RAIZ, PROJETOS, { saida: (id) => {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(PROJETOS, 'video-' + id, 'pedido.json'), 'utf8'));
    if (p.tipo === 'cortes' && p.revisar && !fs.existsSync(path.join(PROJETOS, 'video-' + id, 'cortes', 'cortes.json'))) return 'edicao.json';
    return saidaDoPedido(p);
  } catch { return 'video_editado.mp4'; }
}, aoTerminar: (id, e, ctx) => {
  guardarNoPerfil(id, e, ctx);
  instagram?.aoTerminarProjeto?.(id, e, ctx).catch?.((err) => console.error('[instagram] erro no hook pós-render:', err.message));
  aoTerminarProjetoYouTube(id, e, ctx).catch?.((err) => console.error('[youtube] erro no hook pós-render:', err.message));
  gdrive?.aoTerminarProjeto?.(id, e, ctx).catch?.((err) => console.error('[gdrive] erro no backup pós-render:', err.message));
} });
// "⭐ Guardar no perfil" (janela de ajuste): o ajuste deu certo → vira regra do perfil do canal (a IA escreve a regra geral em
// trabalho\regra-perfil.txt; sem ela, vale o próprio pedido) e o edicao.json deste vídeo vira o modelo aprovado do canal
function guardarNoPerfil(id, e, { etapa }) {
  if (!e.guardarNoPerfil || e.status !== 'pronto') return;
  const pasta = path.join(PROJETOS, 'video-' + id);
  let ped = {}; try { ped = JSON.parse(fs.readFileSync(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
  const p = ped.perfilCanal ? lerPerfil(ped.perfilCanal) : null;
  if (!p) { etapa('Não guardei no perfil: este vídeo não tem perfil de canal (ou ele foi apagado).'); return; }
  let regra = ''; try { regra = fs.readFileSync(path.join(pasta, 'trabalho', 'regra-perfil.txt'), 'utf8').trim(); } catch {}
  regra = (regra || e.ajuste || '').replace(/\s+/g, ' ').slice(0, 600);
  acrescentarRegra(p.id, { texto: regra, deVideo: id, pedido: e.ajuste });
  try { guardarModelo(p.id, pasta); } catch {}
  try { fs.rmSync(path.join(pasta, 'trabalho', 'regra-perfil.txt'), { force: true }); } catch {}
  e.guardadoNoPerfil = { perfil: p.nome, regra };
  etapa(`⭐ Guardado no perfil «${p.nome}»: ${regra}`);
}
const editorCenas = criarEditorCenas({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, enviarArquivo: (...a) => enviarArquivo(...a), editorClaude: editor, log: (...a) => console.log(...a) });
const imagemIA = criarImagemIA({ PROJETOS, slug: (t) => slug(t), enviarArquivo: (...a) => enviarArquivo(...a), paraLixeira: (...a) => paraLixeira(...a), log: (...a) => console.log(...a) }); // Thumbnail: "Criar com IA"
const recorte = criarRecorte({ RAIZ, log: (...a) => console.log(...a) }); // Thumbnail: recorte da pessoa e rostos (motor\recorte.mjs)
const gerarVoz = criarGerarVoz({ RAIZ, pastaDaVoz: (id) => pastaDaVoz(id), log: (...a) => console.log(...a) }); // menu Gerar voz (motor\gerar-voz.mjs)
const midia = criarMidia({ pastaDoProjeto: (id) => pastaDoProjeto(id), log: (...a) => console.log(...a) });
const fabrica = criarFabrica({
  pastaDoProjeto: (id) => pastaDoProjeto(id),
  editor,
  perguntarClaude,
  visuais: () => visuais(),
  slug: (t) => slug(t),
  lerBiblioteca,
  obterGDrive: () => gdrive,
  log: (...a) => console.log(...a),
});
const cenasUsuario = criarCenasUsuario({ RAIZ, enviarArquivo: (...a) => enviarArquivo(...a), log: (...a) => console.log(...a) }); // menu Cenas (cenas\)
const editorTela = criarEditorTela({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, enviarArquivo: (...a) => enviarArquivo(...a), editorClaude: editor, log: (...a) => console.log(...a) });
const animados = criarRotasAnimado({ RAIZ, PROJETOS, pastaDoProjeto: (id) => pastaDoProjeto(id), slug: (t) => slug(t), ffmpeg }); // cortes em pé de animado + foto da thumbnail
const revisao = criarRevisao({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, log: (...a) => console.log(...a) });
aoVivo = criarAoVivo({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), editor, log: (...a) => console.log(...a) });
// menu "Importar biblioteca": o Claude estuda vídeos de exemplo e cria um estilo de edição novo (projetos\estilo-<nome>\)
// também faz os ajustes e as variações de qualquer estilo (menu "Estilos de vídeo")
const lerJsonSeguro = (arq) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return null; } };
const criadorEstilos = criarEditor(RAIZ, PROJETOS, {
  prefixo: 'estilo-', saida: 'exemplo.mp4', textoPronto: 'Estilo pronto!',
  prompt: (id, ajuste, temSaida) => promptEstilo(id, ajuste, temSaida, {
    pedido: lerJsonSeguro(path.join(PROJETOS, `estilo-${id}`, 'pedido.json')) || {},
    estilo: lerJsonSeguro(path.join(PROJETOS, `estilo-${id}`, 'estilo.json')),
  }),
});
// menu "Perfis de canal" (interface\perfis.mjs): o padrão de cada canal para roteiro e vídeo + a IA que cria o perfil
const perfis = criarPerfis({ RAIZ, PROJETOS, criarEditor, baixarLink, enviarArquivo: (...a) => enviarArquivo(...a), paraLixeira: (...a) => paraLixeira(...a), log: (...a) => console.log(...a) });

// paletas/estilos/transições do motor\visuais.mjs — relidos quando o arquivo muda (um estilo novo criado pelo
// "Importar biblioteca" aparece na tela sem precisar fechar e abrir o servidor)
const ARQ_VISUAIS = path.join(RAIZ, 'motor', 'visuais.mjs');
let cacheVisuais = null;
async function visuais() {
  const mt = fs.statSync(ARQ_VISUAIS).mtimeMs + '-' + encodeURIComponent(marcaPacotes()); // estilo importado (.zip) entrou, saiu ou foi trocado = relê também
  if (!cacheVisuais || cacheVisuais.mt !== mt) {
    try { cacheVisuais = { mt, ...(await import(pathToFileURL(ARQ_VISUAIS).href + '?v=' + mt)) }; }
    catch (e) { if (!cacheVisuais) throw e; console.error('visuais.mjs com erro, usando a versão anterior:', e.message); }
  }
  return cacheVisuais;
}
await visuais();
const PORTA = Number(process.env.PORTA || 4600);
const MODO_SERVIDOR = process.env.STUDIO_SERVER_MODE === '1' || process.env.STUDIO_SERVER_MODE === 'true';
const HOST_BIND = process.env.STUDIO_HOST || (MODO_SERVIDOR ? '0.0.0.0' : '127.0.0.1');
const PUBLIC_ORIGIN = String(process.env.STUDIO_PUBLIC_ORIGIN || '').trim().replace(/\/+$/, '');
let PUBLIC_HOST = '';
try { if (PUBLIC_ORIGIN) PUBLIC_HOST = new URL(PUBLIC_ORIGIN).host.toLowerCase(); } catch {}
const oidc = criarOidc();
instagram = criarInstagram({
  pastaDados: path.join(PASTA_APP, 'instagram'),
  pastaDoProjeto: (id) => pastaDoProjeto(id),
  listarProjetos,
  publicOrigin: PUBLIC_ORIGIN,
  log: (...a) => console.log(...a),
});
function obterProjetosEmUso() {
  const emUso = new Set();
  try {
    const f = editor.resumoFila();
    if (f?.rodando?.id) emUso.add(f.rodando.id);
    for (const it of (f?.fila || [])) if (it?.id) emUso.add(it.id);
  } catch {}
  try {
    for (const it of (instagram?.lerFila?.() || [])) {
      if (['rascunho', 'agendado'].includes(it?.status) && it?.projetoId) emUso.add(it.projetoId);
    }
  } catch {}
  try {
    const ytUploads = youtube?.contexto?.()?.uploads?.listar?.() || [];
    for (const u of ytUploads) {
      if (!['rascunho', 'na-fila', 'enviando', 'pausado'].includes(u?.status)) continue;
      const m = String(u?.arquivo || '').match(/video-([^/\\]+)/);
      if (m?.[1]) emUso.add(m[1]);
    }
  } catch {}
  return emUso;
}

gdrive = criarGDrive({
  pastaDados: path.join(PASTA_APP, 'gdrive'),
  pastaDoProjeto: (id) => pastaDoProjeto(id),
  listarProjetos,
  publicOrigin: PUBLIC_ORIGIN,
  porta: PORTA,
  obterProjetosEmUso,
  log: (...a) => console.log(...a),
});
gdrive.iniciarLimpezaPeriodica();

function hostPermitido(req, { allowInternalHealth = false } = {}) {
  if (hostLocal(req, PORTA)) return true;
  if (!MODO_SERVIDOR) return false;
  const h = String(req.headers.host || '').toLowerCase();
  if (PUBLIC_HOST && h === PUBLIC_HOST) return true;
  if (allowInternalHealth && (h === `imobos_studio_studio:${PORTA}` || h === `studio:${PORTA}` || h === `localhost:${PORTA}` || h === `127.0.0.1:${PORTA}`)) return true;
  return false;
}

// área YouTube (APIs oficiais do Google; dados em %APPDATA%\VolktraEditor\youtube ou VOLKTRA_YT_DADOS) — interface\youtube\
const sessaoOk = (req) => {
  if (!hostPermitido(req)) return false;
  if (MODO_SERVIDOR) {
    if (!oidc.getSessionFromRequest(req)) return false;
    return req.headers['x-volktra-sessao'] === SESSAO || origemLocal(req);
  }
  return req.headers['x-volktra-sessao'] === SESSAO;
};
youtube = await criarModuloYouTube({
  porta: PORTA,
  lerCorpo,
  json,
  publicOrigin: PUBLIC_ORIGIN || null,
  hostPermitido: (req) => hostPermitido(req),
  sessaoPermitida: sessaoOk,
});

function resumoYouTubeOperacional() {
  const ctx = youtube?.contexto?.();
  if (!ctx) {
    return { conectado: false, canais: [], total_fila: 0, prontos_hoje: 0, cota: null, uploads_pendentes: [] };
  }
  const conexoes = ctx.servico.listarConexoes();
  const uploads = ctx.uploads.listar();
  const cota = ctx.cota.resumo();
  const hojeBrt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const canais = conexoes.map((c) => {
    let stats = null;
    try {
      const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get('painel_canal:' + c.id);
      if (row?.value) stats = JSON.parse(row.value);
    } catch {}
    let views7d = null;
    let subs7d = null;
    try {
      const corte = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      const r = ctx.db.prepare('SELECT SUM(views) v, SUM(subs_gained - subs_lost) s FROM analytics_daily WHERE connection_id = ? AND date >= ?').get(c.id, corte);
      if (r && r.v !== null) views7d = Number(r.v || 0);
      if (r && r.s !== null) subs7d = Number(r.s || 0);
    } catch {}
    return {
      id: c.id,
      titulo: c.titulo || 'Canal',
      status: c.status,
      pode_upload: Array.isArray(c.permissoes) && c.permissoes.includes('upload'),
      inscritos: stats?.inscritos ?? null,
      views_totais: stats?.viewsTotais ?? null,
      videos: stats?.videos ?? null,
      views_7d: views7d,
      saldo_inscritos_7d: subs7d,
    };
  });
  const uploadsPendentes = uploads.filter((u) => ['rascunho', 'na-fila', 'enviando', 'pausado', 'erro'].includes(u.status));
  const prontosHoje = uploads.filter((u) => u.status === 'pronto' && String(u.atualizadoEm || '').slice(0, 10) === hojeBrt).length;
  return {
    conectado: conexoes.some((c) => c.status === 'ok'),
    canais,
    total_fila: uploadsPendentes.length,
    prontos_hoje: prontosHoje,
    cota: cota ? { usado: cota.usado, limite: cota.limite, esgotada: Boolean(cota.esgotada) } : null,
    uploads_pendentes: uploadsPendentes.slice(0, 8).map((u) => ({
      id: u.id,
      titulo: String(u.meta?.titulo || u.nome || '').slice(0, 80),
      status: u.status,
      publicacao: u.meta?.publicacao || 'privado',
    })),
  };
}

function montarCalendarioUnificado(diasN = 7) {
  const n = Math.max(1, Math.min(14, Math.round(Number(diasN) || 7)));
  const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const fmtRot = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit' });
  const baseMs = Date.now();
  const map = new Map();
  const dias = [];
  for (let i = 0; i < n; i++) {
    const dt = new Date(baseMs + i * 86_400_000);
    const key = fmtDia.format(dt);
    const item = {
      data: key,
      rotulo: fmtRot.format(dt),
      instagram: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0 },
      youtube: { prontos: 0, fila: 0 },
      drive: 0,
      radarSlots: [],
    };
    map.set(key, item);
    dias.push(item);
  }
  for (const it of (instagram?.lerFila?.() || [])) {
    const dStr = String(it?.agendadoPara || it?.atualizadoEm || it?.criadoEm || '').slice(0, 10);
    const b = map.get(dStr);
    if (!b) continue;
    if (it.status === 'publicado') b.instagram.publicados += 1;
    else if (it.status === 'agendado') b.instagram.agendados += 1;
    else if (it.status === 'rascunho') b.instagram.rascunhos += 1;
    else if (it.status === 'erro') b.instagram.erros += 1;
  }
  for (const u of (youtube?.contexto?.()?.uploads?.listar?.() || [])) {
    const dStr = String(u?.meta?.publicarEm || u?.atualizadoEm || u?.criadoEm || '').slice(0, 10);
    const b = map.get(dStr);
    if (!b) continue;
    if (u.status === 'pronto') b.youtube.prontos += 1;
    else if (['rascunho', 'na-fila', 'enviando', 'pausado'].includes(u.status)) b.youtube.fila += 1;
  }
  for (const h of (gdrive?.lerHistorico?.() || [])) {
    if (h?.status !== 'enviado') continue;
    const dStr = String(h?.criadoEm || '').slice(0, 10);
    const b = map.get(dStr);
    if (b) b.drive += 1;
  }
  const radCfg = radar?.lerConfig?.();
  if (radCfg?.ativo && Array.isArray(radCfg.diasSemana) && Array.isArray(radCfg.horarios)) {
    for (const d of dias) {
      const dow = new Date(`${d.data}T12:00:00Z`).getUTCDay();
      if (radCfg.diasSemana.includes(dow)) d.radarSlots = [...radCfg.horarios];
    }
  }
  return { dias };
}
radar = criarRadarCron({
  pastaDados: path.join(PASTA_APP, 'radar'),
  pastaDoProjeto: (id) => pastaDoProjeto(id),
  editor,
  perguntarIA: perguntarClaude,
  infoLink: infoDoLink,
  buscarYouTubeIdeias: (q) => {
    const ideias = youtube?.contexto?.()?.ideias;
    if (!ideias) throw new Error('YouTube Ideias não inicializado.');
    return ideias.buscar(q);
  },
  obterContextoFabrica: (sel) => fabrica.resumoReceita?.(sel) || '',
  visuais: () => visuais(),
  slug: (t) => slug(t),
  log: (...a) => console.log(...a),
});

function lerTokenStatusImobos() {
  const filePath = String(process.env.IMOBOS_STATUS_TOKEN_FILE || '').trim();
  if (filePath) {
    try {
      const content = fs.readFileSync(filePath, 'utf8').trim();
      if (content) return content;
    } catch {}
  }
  return String(process.env.IMOBOS_STATUS_TOKEN || '').trim();
}

function verificarBearerImobos(req, res) {
  const expected = lerTokenStatusImobos();
  if (!expected) {
    json(res, 503, { error: 'status adapter not configured' }, { 'Cache-Control': 'no-store' });
    return false;
  }
  const auth = String(req.headers.authorization || '');
  const idx = auth.indexOf(' ');
  const scheme = idx > 0 ? auth.slice(0, idx).toLowerCase() : '';
  const provided = idx > 0 ? auth.slice(idx + 1).trim() : '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (scheme !== 'bearer' || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    json(res, 401, { error: 'unauthorized' }, { 'Cache-Control': 'no-store' });
    return false;
  }
  return true;
}
// tela "Atualizações" (motoratualizar.mjs): conferir/baixar/aplicar a versão nova e o Claude trazer de volta as mudanças do usuário
const atualizacoes = criarAtualizacoes({ RAIZ, lerCorpo, json, trabalhoRodando: () => trabalhoRodando(), log: (...a) => console.log(...a),
  sessaoOk });
// telas "Saúde do programa" (consertar, relatório, boas-vindas) e "Assistentes de IA" (instalar, entrar, testar)
const saude = criarSaude({ RAIZ, PROJETOS, lerCorpo, json, sessaoOk, trabalhoRodando: () => trabalhoRodando(), log: (...a) => console.log(...a) });
const contasIA = criarContasIA({ lerCorpo, json, sessaoOk, trabalhoRodando: () => trabalhoRodando(), log: (...a) => console.log(...a) });

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.json': 'application/json',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.srt': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac',
};
const EXT_VIDEO = ['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v'];
// personagens do formulário → pedido.personagens { modo, lista: [{ id, nome, cor, arquivos }], semDono }
function personagensDoPedido(d) {
  const lista = [], usados = new Set();
  for (const p of (Array.isArray(d?.lista) ? d.lista : []).slice(0, 12)) {
    const nome = String(p?.nome || '').trim().slice(0, 40), base = idDe(nome) || 'personagem'; let id = base;
    for (let i = 2; usados.has(id); i++) id = `${base}-${i}`;
    usados.add(id); lista.push({ id, nome: nome || `Personagem ${lista.length + 1}`, ...(/^#[0-9a-f]{6}$/i.test(p?.cor || '') ? { cor: p.cor } : {}), arquivos: [] });
  }
  return { modo: d?.modo === 'juntas' ? 'juntas' : 'separadas', lista, semDono: [] };
}
const EXT_AUDIO = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.webm']; // .webm = narração gravada no próprio app (Gravar narração)
const EXT_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']; // materiais de apoio do vídeo animado (cards, ícones, prints)

// "Meu Vídeo Novo!" → "meu-video-novo"
function slug(txt) {
  return String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
// nome de arquivo seguro (sem pastas, sem caracteres proibidos no Windows)
function nomeSeguro(nome) {
  const base = path.basename(String(nome || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return base && base !== '.' && base !== '..' ? base.slice(0, 150) : null;
}
function pastaDoProjeto(id) {
  const s = slug(id);
  if (!s) return null;
  return path.join(PROJETOS, `video-${s}`);
}
// pedido vindo da própria tela do programa? (navegador manda Origin/Sec-Fetch-Site; programa sem navegador não manda nenhum)
function origemLocal(req) {
  const origem = req.headers.origin;
  if (origem !== undefined) {
    if (origem === `http://localhost:${PORTA}` || origem === `http://127.0.0.1:${PORTA}`) return true;
    if (PUBLIC_ORIGIN && origem === PUBLIC_ORIGIN) return true;
    return false;
  }
  const site = req.headers['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}
function json(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(obj));
}
async function lerCorpo(req, limite = 2_000_000, bruto = false) {
  let tam = 0; const partes = [];
  for await (const p of req) { tam += p.length; if (tam > limite) throw new Error('corpo grande demais'); partes.push(p); }
  const b = Buffer.concat(partes);
  return bruto ? b : b.toString('utf8');
}

// ---------- aprimorador de voz: uma pasta voz-<nome> por narração ----------
function pastaDaVoz(id) {
  const s = slug(id);
  return s ? path.join(PROJETOS, `voz-${s}`) : null;
}
async function lerInfoVoz(pasta) {
  try { return JSON.parse(await fsp.readFile(path.join(pasta, 'voz.json'), 'utf8')); } catch { return {}; }
}
async function listarVozes() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('voz-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    const info = await lerInfoVoz(pasta);
    const st = await fsp.stat(pasta);
    lista.push({
      id: d.name.slice(4), pasta: d.name,
      titulo: info.titulo || d.name.slice(4),
      original: info.original || null, gerada: info.gerada === true,
      pronto: fs.existsSync(path.join(pasta, 'voz_aprimorada.mp3')),
      ultimo: info.ultimo || null,
      criadoEm: info.criadoEm || st.birthtime.toISOString(),
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}
const vozesOcupadas = new Set();
const downloads = new Map(); // id do projeto → { status, pct, fase, velocidade, eta, erro, ctrl } (vídeo baixado por link)

// ---------- importar biblioteca: uma pasta estilo-<nome> por importação ----------
function pastaDoEstilo(id) {
  const s = slug(id);
  return s ? path.join(PROJETOS, `estilo-${s}`) : null;
}
const baixandoEstilo = new Map(); // id do estilo → { status: baixando|erro, pct, erro, ctrl } ("Clonar estilo" da área YouTube)
async function listarImportacoes() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    let pedido = {}, estilo = null;
    try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
    try { estilo = JSON.parse(await fsp.readFile(path.join(pasta, 'estilo.json'), 'utf8')); } catch {}
    const id = d.name.slice(7);
    const ed = criadorEstilos.estado(id);
    const pronto = fs.existsSync(path.join(pasta, 'exemplo.mp4'));
    const dl = baixandoEstilo.get(id); // "Clonar estilo" (área YouTube): baixando o vídeo de referência
    const status = ['editando', 'na-fila'].includes(ed?.status) ? ed.status : pronto ? 'pronto'
      : dl?.status === 'baixando' ? 'baixando' : dl?.status === 'erro' || pedido.status === 'erro-download' ? 'erro-download'
      : ed?.status === 'erro' ? 'erro' : (pedido.status === 'enviando' || pedido.status === 'baixando' ? 'enviando' : 'aguardando');
    lista.push({
      id, pasta: d.name, titulo: pedido.titulo || id, observacoes: pedido.observacoes || '', videos: pedido.videos || [],
      embutido: !!pedido.embutido, baseDe: pedido.baseDe || null, doPrompt: !!pedido.doPrompt,
      origem: pedido.origem || null, baixando: dl ? { pct: Math.round(dl.pct || 0), erro: dl.erro || null } : null,
      estilo, pronto, status, criadoEm: pedido.criadoEm || (await fsp.stat(pasta)).birthtime.toISOString(),
      ultimaEtapa: ed?.etapas?.at(-1)?.texto || null, posicaoFila: ed?.posicaoFila || 0, podeRetomar: ed?.status === 'erro' && !!ed.podeRetomar,
      versao: pronto ? Math.round(fs.statSync(path.join(pasta, 'exemplo.mp4')).mtimeMs) : 0,
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}

// ---------- biblioteca de estilos (menu "Estilos de vídeo"): todos os estilos do ESTILOS, os de fábrica e os criados ----------
// pasta estilo-* de cada estilo (pelo estilo.json; a importação/variação ganha da pasta de ajustes de fábrica)
function pastasPorEstilo() {
  const mapa = new Map();
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const est = lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'));
    if (!est?.id) continue;
    const embutido = !!lerJsonSeguro(path.join(PROJETOS, d.name, 'pedido.json'))?.embutido;
    const atual = mapa.get(est.id);
    if (!atual || (atual.embutido && !embutido)) mapa.set(est.id, { pasta: d.name.slice(7), embutido });
  }
  return mapa;
}
// vídeo de exemplo de um estilo: o mais novo entre o exemplo.mp4 da pasta e o vídeo do modelo em exemplos\
function exemploDoEstilo(estiloId, pastaId) {
  let melhor = null;
  for (const arq of [pastaId && path.join(PROJETOS, `estilo-${pastaId}`, 'exemplo.mp4'), path.join(RAIZ, modeloDoEstilo(estiloId), 'video_editado.mp4')]) {
    if (!arq) continue;
    try { const m = fs.statSync(arq).mtimeMs; if (!melhor || m > melhor.m) melhor = { arq, m }; } catch {}
  }
  return melhor;
}
// prévias curtas do estilo (motor\previas-estilos.mjs): { vertical: versão, horizontal: versão } — 0 = não tem
function previasDoEstilo(id) {
  const doPacote = (o) => { try { return Math.round(fs.statSync(path.join(pacoteDoEstilo(id).pastaPrevias, `${o}.mp4`)).mtimeMs); } catch { return 0; } };
  const v = (o) => { for (const p of [path.join(AQUI, 'publico'), path.join(PASTA_PREMIUM, 'publico')]) { try { return Math.round(fs.statSync(path.join(p, 'estilos', 'previas', `${id}-${o}.mp4`)).mtimeMs); } catch {} } return doPacote(o); };
  return { vertical: v('vertical'), horizontal: v('horizontal') };
}
function anotarAjuste(pastaId, texto) {
  const arq = path.join(PROJETOS, `estilo-${pastaId}`, 'pedido.json');
  const p = lerJsonSeguro(arq); if (!p) return;
  p.ajustes = [...(p.ajustes || []), { texto: String(texto).slice(0, 2000), em: new Date().toISOString() }].slice(-30);
  fs.writeFileSync(arq, JSON.stringify(p, null, 1), 'utf8');
}
async function listarBiblioteca() {
  const { ESTILOS } = await visuais();
  const pastas = pastasPorEstilo(), pacotes = new Map(listarPacotes().map((p) => [p.id, p]));
  const estado = (pastaId) => {
    const ed = pastaId ? criadorEstilos.estado(pastaId) : null;
    return { status: ed?.status || null, ultimaEtapa: ed?.etapas?.at(-1)?.texto || null, posicaoFila: ed?.posicaoFila || 0, resumo: ed?.status === 'pronto' ? ed.resumo || null : null };
  };
  const lista = Object.entries(ESTILOS).map(([id, x]) => {
    const pastaId = pastas.get(id)?.pasta || null;
    const ped = pastaId ? lerJsonSeguro(path.join(PROJETOS, `estilo-${pastaId}`, 'pedido.json')) || {} : {};
    const ex = exemploDoEstilo(id, pastaId), pac = x.pacote ? pacotes.get(id) : null;
    return {
      id, nome: x.nome || id, desc: x.desc || '', pasta: pastaId, ...(pac ? { pacote: { versao: pac.versao, autor: pac.autor } } : {}),
      origem: pac ? 'pacote' : !pastaId || ped.embutido ? 'fabrica' : ped.baseDe ? 'variacao' : ped.doPrompt ? 'descricao' : ped.origem ? 'clonado' : 'importado', baseDe: ped.baseDe || null,
      ajustes: (ped.ajustes || []).slice(-5).reverse(), exemplo: ex ? Math.round(ex.m) : 0,
      miniatura: fs.existsSync(path.join(AQUI, 'publico', 'estilos', `${id}.jpg`)) || fs.existsSync(path.join(PASTA_PREMIUM, 'publico', 'estilos', `${id}.jpg`)) || !!(pac?.pastaPrevias && fs.existsSync(path.join(pac.pastaPrevias, 'capa.jpg'))), ...estado(pastaId),
      previa: previasDoEstilo(id),
    };
  });
  // variações ainda sendo criadas (o estilo novo ainda não está no ESTILOS)
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const ped = lerJsonSeguro(path.join(PROJETOS, d.name, 'pedido.json'));
    const est = lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'));
    if (!(ped?.baseDe || ped?.doPrompt) || (est?.id && ESTILOS[est.id])) continue;
    lista.push({ id: null, nome: ped.titulo, desc: ped.baseDe ? `Variação de "${ESTILOS[ped.baseDe]?.nome || ped.baseDe}": ${ped.observacoes || ''}` : ped.observacoes || '', pasta: d.name.slice(7),
      origem: ped.baseDe ? 'variacao' : 'descricao', baseDe: ped.baseDe || null, ajustes: [], exemplo: 0, miniatura: false, ...estado(d.name.slice(7)) });
  }
  // excluídos: vão no fim com excluido: true (a tela mostra só a opção de trazer de volta)
  const ocultos = estilosExcluidos();
  return lista.map((x) => (x.id && ocultos.has(x.id) ? { ...x, excluido: true } : x));
}

// ---------- excluir estilo (Estilos de vídeo / Importar biblioteca) ----------
// O código do estilo continua no motor\visuais.mjs (vídeos já feitos com ele refazem igual); excluir = tirar o estilo das listas
// (projetos\estilos-excluidos.json: id → data) + as pastas projetos\estilo-*\ dele (vídeos de exemplo, análise) vão para a Lixeira.
// Um estilo criado depois com o mesmo id (estilo.json mais novo que a exclusão) volta a aparecer sozinho.
const ARQ_EXCLUIDOS = path.join(PROJETOS, 'estilos-excluidos.json');
function estilosExcluidos() {
  const lista = lerJsonSeguro(ARQ_EXCLUIDOS) || {};
  const ocultos = new Set(Object.keys(lista));
  if (!ocultos.size) return ocultos;
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const arq = path.join(PROJETOS, d.name, 'estilo.json'), id = lerJsonSeguro(arq)?.id;
    try { if (ocultos.has(id) && fs.statSync(arq).mtimeMs > Date.parse(lista[id])) ocultos.delete(id); } catch {}
  }
  return ocultos;
}
function marcarExcluido(id, excluir) {
  const lista = lerJsonSeguro(ARQ_EXCLUIDOS) || {};
  if (excluir) lista[id] = new Date().toISOString(); else delete lista[id];
  fs.writeFileSync(ARQ_EXCLUIDOS, JSON.stringify(lista, null, 1), 'utf8');
}
// { estiloId } = estilo da biblioteca (+ todas as pastas dele) · { pastaId } = uma importação (+ o estilo que ela criou)
async function excluirEstilo({ estiloId, pastaId }) {
  const { ESTILOS, ESTILO_PADRAO } = await visuais();
  const pastas = new Set();
  if (pastaId) {
    if (!fs.existsSync(pastaDoEstilo(pastaId))) throw Object.assign(new Error('Essa importação não existe mais.'), { status: 404 });
    pastas.add(slug(pastaId));
    const id = lerJsonSeguro(path.join(pastaDoEstilo(pastaId), 'estilo.json'))?.id;
    if (id && ESTILOS[id]) estiloId = id;
  }
  if (estiloId) {
    if (!ESTILOS[estiloId]) throw Object.assign(new Error('Não achei esse estilo.'), { status: 404 });
    if (estiloId === ESTILO_PADRAO) throw new Error('Esse é o estilo padrão do Vídeo animado: ele não pode ser excluído.');
    for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
      if (d.isDirectory() && d.name.startsWith('estilo-') && lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'))?.id === estiloId) pastas.add(d.name.slice(7));
    }
  }
  for (const p of pastas) {
    if (['editando', 'na-fila'].includes(criadorEstilos.estado(p)?.status)) throw new Error(`O ${nomeIA()} está mexendo nesse estilo agora. Cancele (botão Acompanhar → Cancelar) e tente de novo.`);
    if (baixandoEstilo.get(p)?.status === 'baixando') throw new Error('O vídeo de referência desse estilo ainda está baixando. Espere terminar e tente de novo.');
  }
  // arquivo aberto (player, Explorer) = o Windows não deixa mover: avisa antes de apagar pela metade
  for (const p of pastas) {
    const pasta = pastaDoEstilo(p), teste = pasta + '.excluindo';
    try { await fsp.rename(pasta, teste); await fsp.rename(teste, pasta); }
    catch {
      if (fs.existsSync(teste) && !fs.existsSync(pasta)) await fsp.rename(teste, pasta).catch(() => {});
      throw new Error('Algum arquivo desse estilo está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
    }
  }
  // estilo importado pronto (.zip): a pasta dele em estilos\ vai junto para a Lixeira (para voltar, é só importar o .zip de novo)
  const pacote = estiloId && ESTILOS[estiloId].pacote ? pacoteDoEstilo(estiloId) : null;
  if (pacote && trabalhoRodando()) throw new Error('Tem um vídeo sendo feito agora. Espere terminar para excluir este estilo.');
  const lixeira = await paraLixeira([...[...pastas].map(pastaDoEstilo), ...(pacote ? [pacote.dir] : [])]);
  for (const p of pastas) { criadorEstilos.esquecer(p); baixandoEstilo.delete(p); }
  if (estiloId) marcarExcluido(estiloId, !pacote);
  console.log(`[excluir] estilo ${estiloId || '-'} · pastas ${[...pastas].join(', ') || '-'} → ${lixeira ? 'Lixeira' : 'apagado'}`);
  return { ok: true, lixeira, estilo: estiloId || null, pastas: [...pastas] };
}

// o que conta como "pronto" em cada tipo de pedido (o "Editar agora" usa a mesma regra)
function saidaDoPedido(pedido) {
  return pedido?.tipo === 'cortes' ? 'cortes/cortes.json' : pedido?.tipo === 'carrossel' ? 'carrossel/carrossel.json' : 'video_editado.mp4';
}
// cortes (vários vídeos curtos) e carrossel (vários slides): lista do que foi gerado
function pecasDoProjeto(pasta, pedido) {
  try {
    if (pedido?.tipo === 'cortes') return JSON.parse(fs.readFileSync(path.join(pasta, 'cortes', 'cortes.json'), 'utf8')).cortes.map((c) => ({ n: c.n, inicio: c.inicio, fim: c.fim, titulo: c.titulo, arquivo: c.arquivo, srt: c.srt, txt: c.txt, duracao: c.duracao, legendaPost: c.legendaPost || '', hashtags: c.hashtags || [] }));
    if (pedido?.tipo === 'carrossel') { const c = JSON.parse(fs.readFileSync(path.join(pasta, 'carrossel', 'carrossel.json'), 'utf8')); return c.slides.map((arquivo) => ({ arquivo, largura: c.largura, altura: c.altura })); }
  } catch {}
  return [];
}

const enviosAtivos = new Map(); // pasta do vídeo → arquivos chegando agora (o cartão mostra "Enviando agora" e não deixa excluir)
async function recebendo(pasta, faz) {
  enviosAtivos.set(pasta, (enviosAtivos.get(pasta) || 0) + 1);
  try { return await faz(); }
  finally { const n = enviosAtivos.get(pasta) - 1; if (n > 0) enviosAtivos.set(pasta, n); else enviosAtivos.delete(pasta); }
}
async function listarProjetos() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('video-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    const arquivos = await fsp.readdir(pasta).catch(() => []);
    if (arquivos.includes('oculto.txt')) continue; // escondido da interface (a pasta continua no disco, ex.: modelos)
    let pedido = null;
    try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
    const st = await fsp.stat(pasta);
    const id = d.name.slice(6);
    const ed = editor.estado(id);
    const saida = saidaDoPedido(pedido), temSaida = fs.existsSync(path.join(pasta, saida));
    // status: editando / na fila / erro (vem do "Editar agora") têm prioridade; senão pronto se já tem o resultado
    // cortes: quantos foram escolhidos e ainda não viraram vídeo (revisão)
    let revisaoResumo = null;
    if (pedido?.tipo === 'cortes') {
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8'));
        if (Array.isArray(cfg.cortes) && cfg.cortes.length) {
          const ger = new Set((JSON.parse(fs.readFileSync(path.join(pasta, 'cortes', 'cortes.json'), 'utf8').toString()).cortes || []).map((c) => c.n));
          const vivos = cfg.cortes.map((c, i) => ({ c, n: i + 1 })).filter((x) => !x.c.descartado);
          revisaoResumo = { sugeridos: vivos.length, gerados: vivos.filter((x) => ger.has(x.n)).length };
        }
      } catch { try { const cfg = JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8')); if (cfg.cortes?.length) revisaoResumo = { sugeridos: cfg.cortes.filter((c) => !c.descartado).length, gerados: 0 }; } catch {} }
    }
    const videos = arquivos.filter(a => EXT_VIDEO.includes(path.extname(a).toLowerCase()) && a !== 'video_editado.mp4' && a !== pedido?.webcam?.arquivo);
    const pecas = pecasDoProjeto(pasta, pedido), mini = fonteDaMiniatura(pasta, { arquivos, pecas, videos, tipo: pedido?.tipo });
    const pendentes = revisaoResumo ? revisaoResumo.sugeridos - revisaoResumo.gerados : 0;
    const status = ['editando', 'na-fila'].includes(ed?.status) ? ed.status
      : pedido?.revisar && pendentes > 0 && ed?.status !== 'erro' ? 'revisar'
      : temSaida ? 'pronto'
      : ed?.status === 'erro' ? 'erro' : (pedido?.status === 'enviando' ? 'enviando' : 'aguardando');
    lista.push({
      id,
      pasta: d.name,
      titulo: pedido?.titulo || d.name.slice(6),
      formato: pedido?.formato || null,
      orientacao: pedido?.orientacao || 'vertical',
      criadoEm: pedido?.criadoEm || st.birthtime.toISOString(),
      videos,
      materiais: Array.isArray(pedido?.materiais) ? pedido.materiais.length : 0,
      editado: temSaida,
      tipo: pedido?.tipo || null,
      perfilCanal: pedido?.perfilCanal || null,
      perfilNome: pedido?.perfilNome || null,
      revisao: revisaoResumo,
      aovivo: pedido?.aovivo ? (() => { const e = aoVivo.estado(id); return e && { status: e.status, gravadoSeg: e.gravadoSeg, transcritoSeg: e.transcritoSeg, cortesACada: e.cortesACada, cortadoAte: e.cortadoAte, cortes: e.cortes }; })() : null,
      pecas,
      miniatura: mini ? `/api/projetos/${id}/miniatura?v=${mini.versao}` : null,
      porLink: !!pedido?.link, enviandoAgora: enviosAtivos.has(pasta),
      temVideoEditado: arquivos.includes('video_editado.mp4'),
      thumb: arquivos.includes('thumb.jpg') ? 'thumb.jpg' : null,
      status,
      temPedido: !!pedido,
      ultimaEtapa: ed?.etapas?.at(-1)?.texto || null,
      andamento: ed?.andamento ? { medido: ed.andamento.medido, geral: ed.andamento.geral } : null,
      posicaoFila: ed?.posicaoFila || 0,
      versao: temSaida ? Math.round(fs.statSync(path.join(pasta, saida)).mtimeMs) : 0,
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}

// ícone do programa (janela, barra de tarefas e atalho): gerado uma vez em interface\icone.png/.ico
try { garantirIcone({ RAIZ, ffmpeg: ffmpeg() }); } catch {}
// com --janela, o programa fecha quando a janela fecha — mas nunca no meio de uma edição, upload ou voz
function trabalhoRodando() {
  if (editor.ocupado() || criadorEstilos.ocupado() || perfis.ocupado()) return `tem edição do ${nomeIA()} rodando`;
  if (atualizacoes?.ocupado()) return 'tem atualização sendo baixada ou mesclada';
  if (saude?.ocupado()) return 'o programa está baixando ou corrigindo uma parte dele';
  if (contasIA?.ocupado()) return 'tem uma IA sendo instalada ou atualizada';
  if (vozesOcupadas.size) return 'tem voz sendo aprimorada';
  if (gerarVoz.ocupado()) return 'tem voz sendo gerada (ou as vozes estão sendo baixadas)';
  if ([...downloads.values(), ...baixandoEstilo.values()].some((d) => d.status === 'baixando')) return 'tem vídeo sendo baixado';
  if (aoVivo?.ocupado()) return 'tem live sendo gravada';
  if (revisao.ocupado()) return 'tem cortes sendo gerados';
  if (editorTela.ocupado() || editorCenas.ocupado()) return 'tem vídeo sendo gerado pelo editor';
  if (limpeza.ocupado()) return 'os arquivos temporários estão sendo limpos';
  if (cenasUsuario.ocupado()) return 'tem uma cena sendo testada';
  try { if (youtube.contexto()?.uploads?.listar().some((i) => ['enviando', 'na-fila', 'thumb'].includes(i.status))) return 'tem upload do YouTube em andamento'; } catch {}
  return null;
}
// o que impede excluir UM projeto (null = pode)
function projetoOcupado(id, pasta) {
  if (enviosAtivos.has(pasta)) return 'os arquivos dele ainda estão sendo enviados';
  if (['editando', 'na-fila'].includes(editor.estado(id)?.status)) return `o ${nomeIA()} está editando esse vídeo (ou ele está na fila)`;
  const live = aoVivo.estado(id);
  if (live && (['gravando', 'encerrando'].includes(live.status) || live.juntando)) return 'a live ainda está sendo gravada';
  if (downloads.get(id)?.status === 'baixando') return 'o vídeo ainda está sendo baixado';
  if (revisao.rodandoEm(id)) return 'os cortes estão sendo gerados';
  if (editorTela.rodandoEm(id) || editorCenas.rodandoEm(id)) return 'o Editor está gerando esse vídeo';
  try {
    const dentro = (a) => a && path.resolve(a).toLowerCase().startsWith(pasta.toLowerCase() + path.sep);
    if (youtube.contexto()?.uploads?.listar().some((i) => ['enviando', 'na-fila', 'thumb'].includes(i.status) && dentro(i.arquivo))) return 'tem um vídeo dele na fila de upload do YouTube';
  } catch {}
  return null;
}
// limpeza dos temporários: o que está em uso não é tocado (motivo aparece na tela)
const limpeza = criarLimpeza(() => opcoesLimpeza());
function opcoesLimpeza() {
  return {
    raizes: [PROJETOS, path.join(RAIZ, 'exemplos')],
    ocupado: (pasta) => {
      const nome = path.basename(pasta);
      if (path.dirname(pasta) !== PROJETOS) return null;
      if (nome.startsWith('video-')) return projetoOcupado(nome.slice(6), pasta);
      if (nome.startsWith('voz-')) return vozesOcupadas.has(pasta) ? 'a voz está sendo aprimorada' : gerarVoz.rodandoEm(nome.slice(4)) ? 'a voz está sendo gerada' : null;
      if (nome.startsWith('estilo-')) return criadorEstilos.ocupado() ? `o ${nomeIA()} está criando ou ajustando um estilo` : null;
      return null;
    },
  };
}
// pasta inteira → Lixeira do Windows (dá para recuperar); sem Lixeira (disco sem ela, pasta grande demais) apaga de vez
async function excluirProjeto(id, pasta) {
  // arquivo aberto (player, Explorer, outro programa) = o Windows não deixa renomear: avisa antes de apagar pela metade
  const teste = pasta + '.excluindo';
  try { await fsp.rename(pasta, teste); await fsp.rename(teste, pasta); }
  catch (e) {
    if (fs.existsSync(teste) && !fs.existsSync(pasta)) await fsp.rename(teste, pasta).catch(() => {});
    throw new Error('Algum arquivo desse vídeo está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
  }
  const lixeira = await paraLixeira([pasta]);
  downloads.delete(id);
  editor.esquecer(id);
  console.log(`[excluir] ${path.basename(pasta)} → ${lixeira ? 'Lixeira' : 'apagado'}`);
  return { ok: true, lixeira };
}
// projeto de cortes: tira os cortes (vídeos, lista escolhida, estado da edição) e mantém o vídeo longo, a fala reconhecida e as
// medições (energia, imagem, chat) → "Editar agora" ou o menu Cortes (Já baixados) fazem cortes novos do zero, sem baixar/transcrever de novo
async function excluirCortes(id, pasta) {
  let pedido = {}; try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
  if (pedido.tipo !== 'cortes') throw new Error('Esse vídeo não é de cortes.');
  const cortes = path.join(pasta, 'cortes');
  if (fs.existsSync(cortes)) {
    const teste = cortes + '-excluindo';
    try { await fsp.rename(cortes, teste); await fsp.rename(teste, cortes); }
    catch {
      if (fs.existsSync(teste) && !fs.existsSync(cortes)) await fsp.rename(teste, cortes).catch(() => {});
      throw new Error('Algum corte está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
    }
  }
  const lixeira = await paraLixeira([cortes, path.join(pasta, 'edicao.json')].filter((c) => fs.existsSync(c)));
  // intermediários dos cortes e o estado da edição do Claude (senão a tela mostraria a edição antiga)
  for (const c of ['cortes', 'claude.json']) await fsp.rm(path.join(pasta, 'trabalho', c), { recursive: true, force: true }).catch(() => {});
  editor.esquecer(id);
  // live que já acabou: o trecho volta a ser "não cortado", mas sem rodada automática (cortes novos só quando o usuário pedir)
  const agenda = path.join(pasta, 'trabalho', 'aovivo-cortes.json');
  try { const a = JSON.parse(await fsp.readFile(agenda, 'utf8')); await fsp.writeFile(agenda, JSON.stringify({ ...a, cortadoAte: 0, rodadas: 0, ultimaRodada: null, cortesACada: 0 }, null, 1)); } catch {}
  console.log(`[excluir] cortes de ${path.basename(pasta)} → ${lixeira ? 'Lixeira' : 'apagados'}`);
  return { ok: true, lixeira };
}
// manda pastas/arquivos para a Lixeira do Windows; o que não couber (disco sem Lixeira, grande demais) é apagado de vez.
// Devolve true se tudo foi para a Lixeira.
async function paraLixeira(caminhos) {
  if (!caminhos.length) return true;
  // VOLKTRA_SEM_LIXEIRA=1 ou Linux/servidor: remove direto sem chamar powershell.exe
  const ps = process.platform === 'win32' && process.env.VOLKTRA_SEM_LIXEIRA !== '1' && await new Promise((ok) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Add-Type -AssemblyName Microsoft.VisualBasic; $F = [Microsoft.VisualBasic.FileIO.FileSystem]; ' +
      'foreach ($c in ($env:VOLKTRA_EXCLUIR | ConvertFrom-Json)) { ' +
      "if (Test-Path -LiteralPath $c -PathType Container) { $F::DeleteDirectory($c, 'OnlyErrorDialogs', 'SendToRecycleBin') } " +
      "elseif (Test-Path -LiteralPath $c) { $F::DeleteFile($c, 'OnlyErrorDialogs', 'SendToRecycleBin') } }"],
      { windowsHide: true, env: { ...process.env, VOLKTRA_EXCLUIR: JSON.stringify(caminhos) } });
    const t = setTimeout(() => p.kill(), 300_000);
    p.on('error', () => { clearTimeout(t); ok(false); });
    p.on('close', (c) => { clearTimeout(t); ok(c === 0); });
  });
  const sobrou = caminhos.filter((c) => fs.existsSync(c));
  for (const c of sobrou) {
    try { await fsp.rm(c, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); }
    catch { throw new Error('Não consegui apagar tudo: algum arquivo está aberto em outro programa. Feche e tente de novo.'); }
  }
  return ps && !sobrou.length;
}
const vigia = MODO_JANELA ? criarVigia({ ocupado: trabalhoRodando, aoFechar: () => process.exit(0), log: console.log }) : null;

const servidor = http.createServer(async (req, res) => {
  try {
    const rawUrl = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${PORTA}`}`);
    const rota = rawUrl.pathname;

    if (MODO_SERVIDOR) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    }

    // Sonda de saúde (Docker Swarm / monitoramento) — sem exigir autenticação
    if (rota === '/health' && req.method === 'GET') {
      return json(res, 200, { status: 'ok', module: 'studio' });
    }

    // Trava de segurança: só o Host esperado (localhost ou STUDIO_PUBLIC_ORIGIN) fala com o servidor.
    if (!hostPermitido(req)) { res.writeHead(403); return res.end(); }

    // Mídias assinadas temporárias (HMAC) para o ingestor do Zernio baixar Reels/carrosséis
    if (instagram && await instagram.rotasPublicas(req, res, rota)) return;

    // Resumo operacional somente leitura v1 para o imobOS Neural (Mobo)
    if (rota === '/imobos/v1/content-summary' && req.method === 'GET') {
      if (!verificarBearerImobos(req, res)) return;
      const sync = rawUrl.searchParams.get('sincronizar') === '1';
      const igRes = instagram ? await instagram.resumoOperacional({ sincronizar: sync }) : {
        conectado_instagram: false, conta_instagram: '', modo_instagram: 'aprovacao',
        hoje_data: '', agora_brt: '', turno_atual: 'manha', total_rascunhos_fila: 0, total_erros_fila: 0,
        hoje: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0, por_turno: { manha: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0, itens: [] }, tarde: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0, itens: [] }, noite: { publicados: 0, agendados: 0, rascunhos: 0, erros: 0, itens: [] } } },
        proximos_agendados: [],
      };
      const cronRes = radar ? radar.resumoOperacional() : null;
      const driveRes = gdrive ? await gdrive.resumoOperacional() : null;
      const ytRes = resumoYouTubeOperacional();
      const calHoje = montarCalendarioUnificado(1).dias[0] || null;
      const filaProd = editor.resumoFila();
      const alertas = [];
      if (igRes.total_erros_fila > 0) alertas.push(`Há ${igRes.total_erros_fila} publicação(ões) no Instagram com erro.`);
      if (igRes.total_rascunhos_fila > 0) alertas.push(`Há ${igRes.total_rascunhos_fila} rascunho(s) do Instagram aguardando aprovação.`);
      if (driveRes?.totalErros > 0) alertas.push(`Há ${driveRes.totalErros} falha(s) no backup do Google Drive.`);
      if (cronRes?.ultimaExecucao?.status === 'erro') alertas.push(`Último ciclo do Radar falhou: ${cronRes.ultimaExecucao.motivo}`);
      if (cronRes?.ativo && igRes.turno_atual === 'tarde' && igRes.hoje.por_turno.manha.publicados === 0 && igRes.hoje.por_turno.manha.agendados === 0) {
        alertas.push('Nenhum conteúdo publicado ou agendado no turno da manhã hoje.');
      }
      if (cronRes?.ativo && igRes.turno_atual === 'noite' && igRes.hoje.por_turno.tarde.publicados === 0 && igRes.hoje.por_turno.tarde.agendados === 0) {
        alertas.push('Nenhum conteúdo publicado ou agendado no turno da tarde hoje.');
      }
      return json(res, 200, {
        contract_version: '1.1.0',
        module: 'studio',
        observed_at: new Date().toISOString(),
        ...igRes,
        cron_radar: cronRes,
        google_drive: driveRes,
        youtube: ytRes,
        calendario_hoje: calHoje,
        fila_producao: filaProd,
        alertas,
      }, { 'Cache-Control': 'no-store' });
    }

    if (rota === '/imobos/v1/youtube-summary' && req.method === 'GET') {
      if (!verificarBearerImobos(req, res)) return;
      return json(res, 200, {
        contract_version: '1.0.0',
        module: 'studio',
        observed_at: new Date().toISOString(),
        ...resumoYouTubeOperacional(),
      }, { 'Cache-Control': 'no-store' });
    }

    if (rota === '/imobos/v1/mobo/criar-criativo' && req.method === 'POST') {
      if (!verificarBearerImobos(req, res)) return;
      try {
        const d = JSON.parse((await lerCorpo(req, 64_000)) || '{}');
        const tema = String(d.tema || '').trim().slice(0, 300);
        if (!tema) return json(res, 400, { erro: 'Informe o tema do criativo.' });
        const formato = d.formato === 'carrossel' ? 'carrossel' : 'video';
        const objetivo = String(d.objetivo || 'Gerar engajamento e leads qualificados no Direct').trim().slice(0, 200);
        const chamada = String(d.chamada || 'Comente QUERO para receber os detalhes no Direct').trim().slice(0, 180);
        const estiloFiltro = String(d.estilo || '').trim().toLowerCase();
        const cat = fabrica.carregar?.() || null;
        const estiloObj = estiloFiltro && cat?.meusEstilos
          ? cat.meusEstilos.find((x) => x.id === estiloFiltro || String(x.nome || '').toLowerCase().includes(estiloFiltro))
          : null;
        const receitaTxt = estiloObj ? `Estilo: ${estiloObj.nome} — ${String(estiloObj.o_que_e || '').slice(0, 160)}` : '';
        const prompt = [
          'Você é um diretor criativo sênior da marca trabalhando em português do Brasil (pt-BR).',
          `Crie uma peça autoral no formato ${formato === 'carrossel' ? 'CARROSSEL 4:5 (6-8 slides)' : 'REEL/SHORT vertical 9:16 (30-45s)'}.`,
          `Tema: ${tema}`,
          `Objetivo: ${objetivo}`,
          `CTA final: ${chamada}`,
          receitaTxt ? `Receita Fábrica: ${receitaTxt}` : '',
          'Regras: pt-BR natural, sem colchetes pendentes [CONFIRMAR], legenda <= 2000 caracteres com até 5 hashtags.',
          'Responda com os blocos: TÍTULO, ROTEIRO, LEGENDA INSTAGRAM, PLANO VISUAL.',
        ].filter(Boolean).join('\n');
        const textoIA = await perguntarClaude(prompt, { chave: 'mobo-criativo' });
        const tituloMatch = String(textoIA).match(/(?:^|\n)\s*T[IÍ]TULO\s*[:\-]?\s*\n?([^\n]+)/i);
        const rotMatch = String(textoIA).match(/(?:^|\n)\s*ROTEIRO\s*[:\-]?\s*\n?([\s\S]*?)(?=\n\s*(?:LEGENDA|PLANO VISUAL)|$)/i);
        const legMatch = String(textoIA).match(/(?:^|\n)\s*LEGENDA(?:\s+INSTAGRAM)?\s*[:\-]?\s*\n?([\s\S]*?)(?=\n\s*PLANO VISUAL|$)/i);
        const titulo = (tituloMatch?.[1] || tema).replace(/^["'*#-\s]+|["'*]+$/g, '').trim().slice(0, 72) || tema.slice(0, 72);
        const roteiro = (rotMatch?.[1] || textoIA).trim();
        const legendaInstagram = (legMatch?.[1] || `${titulo}\n\n${chamada}`).trim().slice(0, 2100);
        const { ESTILO_PADRAO } = await visuais();
        const id = `mobo-${(slug(titulo) || 'criativo').slice(0, 28)}-${Date.now().toString(36).slice(-5)}`;
        const pasta = pastaDoProjeto(id);
        await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
        const destino = formato === 'carrossel' ? 'carrossel' : 'animado';
        const youtubeShorts = d.youtube_shorts !== false && formato !== 'carrossel';
        const pedido = {
          titulo,
          id,
          formato: destino,
          orientacao: 'vertical',
          roteiro,
          musica: null,
          plataformas: ['instagram', ...(youtubeShorts ? ['youtube'] : [])],
          instagramAuto: true,
          ...(youtubeShorts ? { youtubeAuto: true } : {}),
          ...(destino === 'carrossel' ? {
            tipo: 'carrossel', formatoPost: 'feed', visual: 'volktra', slides: 'auto', fonteTitulo: null, perfil: '', chamadaFinal: chamada, materiais: [],
          } : {
            estilo: ESTILO_PADRAO, visual: 'volktra', materiais: [],
          }),
          fabrica: {
            origem: 'mobo-voz',
            meuEstiloId: estiloObj?.id || null,
            meuEstiloNome: estiloObj?.nome || null,
          },
          videos: [],
          narracao: null,
          status: 'aguardando',
          criadoEm: new Date().toISOString(),
        };
        await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
        await fsp.writeFile(path.join(pasta, 'roteiro.txt'), roteiro, 'utf8');
        await fsp.writeFile(path.join(pasta, 'fabrica-brief.json'), JSON.stringify({ criadoEm: pedido.criadoEm, titulo, origem: 'mobo-voz', legendaInstagram }, null, 1), 'utf8');
        let edicaoStatus = 'aguardando';
        if (d.iniciar_render !== false) {
          try { edicaoStatus = editor.iniciar(id, '', '')?.status || 'na-fila'; }
          catch (e) { edicaoStatus = `erro: ${e.message}`; }
        }
        return json(res, 201, {
          ok: true,
          id,
          titulo,
          formato,
          estilo: estiloObj?.nome || ESTILO_PADRAO,
          youtube_shorts: youtubeShorts,
          legenda_resumo: legendaInstagram.slice(0, 180),
          edicao_status: edicaoStatus,
          fila: editor.resumoFila(),
        }, { 'Cache-Control': 'no-store' });
      } catch (e) {
        return json(res, 400, { ok: false, erro: e.message }, { 'Cache-Control': 'no-store' });
      }
    }

    if (rota === '/imobos/v1/mobo/radar' && req.method === 'POST') {
      if (!verificarBearerImobos(req, res)) return;
      try {
        const d = JSON.parse((await lerCorpo(req, 32_000)) || '{}');
        const acao = String(d.acao || 'status').trim();
        if (acao === 'status') return json(res, 200, { ok: true, radar: radar.resumoOperacional() }, { 'Cache-Control': 'no-store' });
        if (acao === 'pausar') return json(res, 200, { ok: true, config: radar.atualizarConfig({ ativo: false }), radar: radar.resumoOperacional() });
        if (acao === 'retomar') return json(res, 200, { ok: true, config: radar.atualizarConfig({ ativo: true }), radar: radar.resumoOperacional() });
        if (acao === 'configurar_youtube_auto') {
          return json(res, 200, { ok: true, config: radar.atualizarConfig({ youtubeUploadAutomatico: Boolean(d.ativo) }), radar: radar.resumoOperacional() });
        }
        if (acao === 'adicionar_fonte') {
          const out = radar.adicionarFonte({ tipo: d.tipo || 'pauta', valor: d.valor, rotulo: d.rotulo });
          return json(res, 201, { ok: true, fonte: out.fonte, radar: radar.resumoOperacional() });
        }
        if (acao === 'configurar_receita') {
          const patch = {
            ...(d.meuEstiloId !== undefined ? { meuEstiloId: String(d.meuEstiloId || '') } : {}),
            ...(d.formatoId !== undefined ? { formatoId: String(d.formatoId || '') } : {}),
            ...(d.skillId !== undefined ? { skillId: String(d.skillId || '') } : {}),
          };
          return json(res, 200, { ok: true, config: radar.atualizarConfig({ receitaFabrica: patch }), radar: radar.resumoOperacional() });
        }
        if (acao === 'rodar_agora') {
          const out = await radar.executarCiclo({ origem: 'manual', fonteId: String(d.fonteId || '') });
          return json(res, out.ok ? 201 : 400, out);
        }
        return json(res, 400, { ok: false, erro: `Ação desconhecida: ${acao}` });
      } catch (e) {
        return json(res, 400, { ok: false, erro: e.message }, { 'Cache-Control': 'no-store' });
      }
    }

    if (rota === '/imobos/v1/mobo/publicar' && req.method === 'POST') {
      if (!verificarBearerImobos(req, res)) return;
      try {
        const d = JSON.parse((await lerCorpo(req, 32_000)) || '{}');
        const acao = String(d.acao || 'listar_pendentes').trim();
        if (acao === 'listar_pendentes') {
          const igPend = (instagram?.lerFila?.() || []).filter((x) => x.status === 'rascunho' || x.status === 'erro').map((x) => ({
            id: x.id, titulo: x.titulo, tipoMidia: x.tipoMidia, status: x.status, agendadoPara: x.agendadoPara,
          }));
          const ytPend = (youtube?.contexto?.()?.uploads?.listar?.() || []).filter((u) => ['rascunho', 'pausado', 'erro'].includes(u.status)).map((u) => ({
            id: u.id, titulo: u.meta?.titulo || u.nome, status: u.status, publicacao: u.meta?.publicacao || 'privado',
          }));
          return json(res, 200, { ok: true, instagram_pendentes: igPend, youtube_pendentes: ytPend }, { 'Cache-Control': 'no-store' });
        }
        if (d.confirmado !== true) {
          return json(res, 400, { ok: false, erro: 'Confirmação explícita obrigatória antes de enviar/publicar.' }, { 'Cache-Control': 'no-store' });
        }
        if (acao === 'aprovar_instagram' || acao === 'publicar_instagram_agora') {
          const id = String(d.id || '').trim();
          if (!id) return json(res, 400, { ok: false, erro: 'Informe o ID do rascunho do Instagram.' });
          const item = await instagram.aprovarItem(id, {
            modoEnvio: acao === 'publicar_instagram_agora' ? 'agora' : 'agendar',
            agendadoPara: d.agendadoPara ? String(d.agendadoPara) : undefined,
          });
          return json(res, 200, { ok: true, item }, { 'Cache-Control': 'no-store' });
        }
        if (acao === 'enfileirar_youtube') {
          const uid = String(d.id || '').trim();
          const ctx = youtube?.contexto?.();
          if (!ctx?.uploads || !uid) return json(res, 400, { ok: false, erro: 'Informe o ID do upload do YouTube.' });
          if (d.publicacao) ctx.uploads.atualizar(uid, { publicacao: String(d.publicacao) });
          const out = ctx.uploads.enfileirar(uid);
          return json(res, 200, { ok: true, item: out }, { 'Cache-Control': 'no-store' });
        }
        return json(res, 400, { ok: false, erro: `Ação desconhecida: ${acao}` });
      } catch (e) {
        return json(res, e.statusCode || 400, { ok: false, erro: e.message }, { 'Cache-Control': 'no-store' });
      }
    }

    const url = rawUrl;
    const isHttps = isHttpsRequest(req, PUBLIC_ORIGIN);

    // ---------- Autenticação OIDC (Keycloak SSO) ----------
    if (rota === '/auth/oidc/config' && req.method === 'GET') {
      return json(res, 200, { enabled: oidc.isConfigured(), loginUrl: '/auth/oidc/login' });
    }
    if (rota === '/auth/oidc/me' && req.method === 'GET') {
      const s = oidc.getSessionFromRequest(req);
      if (!s) return json(res, 401, { authenticated: false, erro: 'Não autenticado.' });
      return json(res, 200, { authenticated: true, email: s.email, name: s.name, role: s.role });
    }
    if (rota === '/auth/oidc/login' && req.method === 'GET') {
      if (!oidc.isConfigured()) return json(res, 503, { erro: 'SSO indisponível.' });
      try {
        const { authUrl, state } = await oidc.createAuthRequest();
        res.writeHead(302, {
          Location: authUrl,
          'Set-Cookie': formatCookie(OIDC_STATE_COOKIE, state, { maxAge: 600, path: '/auth/oidc', httpOnly: true, sameSite: 'Lax', secure: isHttps }),
          'Cache-Control': 'no-store',
        });
        return res.end();
      } catch (e) {
        console.error('[oidc] falha ao iniciar login:', e.message);
        res.writeHead(302, { Location: '/?sso_error=indisponivel', 'Cache-Control': 'no-store' });
        return res.end();
      }
    }
    if (rota === '/auth/oidc/callback' && req.method === 'GET') {
      const clearStateCookie = formatCookie(OIDC_STATE_COOKIE, '', { maxAge: 0, path: '/auth/oidc', httpOnly: true, sameSite: 'Lax', secure: isHttps });
      const fail = (reason) => {
        res.writeHead(302, { Location: `/?sso_error=${encodeURIComponent(reason)}`, 'Set-Cookie': clearStateCookie, 'Cache-Control': 'no-store' });
        return res.end();
      };
      if (!oidc.isConfigured()) return fail('indisponivel');
      if (url.searchParams.get('error')) return fail('cancelado');
      const code = url.searchParams.get('code') || '';
      const state = url.searchParams.get('state') || '';
      const cookies = parseOidcCookies(req.headers.cookie);
      const cookieState = cookies[OIDC_STATE_COOKIE] || '';
      if (!code || !state || !cookieState || cookieState !== state) return fail('estado_invalido');
      const saved = oidc.consumeAuthState(state);
      if (!saved) return fail('estado_invalido');
      let claims;
      try {
        const tokens = await oidc.exchangeCodeForTokens(code, saved.codeVerifier);
        claims = await oidc.verifyIdToken(tokens.id_token, saved.nonce);
      } catch (e) {
        console.error('[oidc] falha no callback:', e.message);
        return fail('token_invalido');
      }
      const identity = oidc.resolveIdentity(claims.iss, claims.sub);
      if (!identity) return fail('acesso_nao_vinculado');
      const { token } = oidc.createSession({
        iss: claims.iss,
        sub: claims.sub,
        role: identity.role,
        email: identity.email || claims.email || '',
        name: identity.name || claims.name || claims.preferred_username || 'Ricardo',
      });
      res.writeHead(302, {
        Location: '/',
        'Set-Cookie': [
          clearStateCookie,
          formatCookie(OIDC_SESSION_COOKIE, token, { maxAge: 30 * 24 * 3600, path: '/', httpOnly: true, sameSite: 'Lax', secure: isHttps }),
        ],
        'Cache-Control': 'no-store',
      });
      return res.end();
    }
    if (rota === '/auth/oidc/backchannel-logout' && req.method === 'POST') {
      if (!oidc.isConfigured()) return json(res, 503, { erro: 'SSO indisponível.' });
      const raw = await lerCorpo(req, 64_000);
      const params = new URLSearchParams(raw);
      const logoutToken = String(params.get('logout_token') || '').trim();
      if (!logoutToken) return json(res, 400, { erro: 'logout_token ausente.' });
      try {
        const { iss, sub } = await oidc.verifyLogoutToken(logoutToken);
        oidc.destroySessionsByIdentity(iss, sub);
        return json(res, 200, { ok: true });
      } catch {
        return json(res, 400, { erro: 'logout_token inválido.' });
      }
    }
    if (rota === '/auth/oidc/logout' && (req.method === 'GET' || req.method === 'POST')) {
      const cookies = parseOidcCookies(req.headers.cookie);
      const token = cookies[OIDC_SESSION_COOKIE] || '';
      if (token) oidc.destroySessionToken(token);
      const clearSession = formatCookie(OIDC_SESSION_COOKIE, '', { maxAge: 0, path: '/', httpOnly: true, sameSite: 'Lax', secure: isHttps });
      if (req.method === 'POST' && String(req.headers.accept || '').includes('application/json')) {
        return json(res, 200, { ok: true }, { 'Set-Cookie': clearSession });
      }
      res.writeHead(302, { Location: '/', 'Set-Cookie': clearSession, 'Cache-Control': 'no-store' });
      return res.end();
    }

    // ---------- Gate fail-closed no modo servidor ----------
    if (MODO_SERVIDOR) {
      const publicAsset = ['/favicon.svg', '/logo', '/logo.png', '/imobos-theme.css'].includes(rota);
      if (!publicAsset) {
        if (!oidc.isConfigured()) {
          if (rota === '/' || rota === '/index.html') {
            res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            return res.end(renderLoginGateHtml('indisponivel'));
          }
          return json(res, 503, { erro: 'Autenticação OIDC não configurada neste servidor.' });
        }
        const session = oidc.getSessionFromRequest(req);
        if (!session) {
          if ((rota === '/' || rota === '/index.html') && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            return res.end(renderLoginGateHtml(url.searchParams.get('sso_error') || ''));
          }
          if (rota.startsWith('/api/') || rota.startsWith('/projetos/') || rota.startsWith('/thumbs-salvas/') || rota === '/oauth/callback' || rota === '/oauth/drive/callback') {
            return json(res, 401, { erro: 'Autenticação necessária.' });
          }
          res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' });
          return res.end();
        }
      }
    }

    // Pedido que muda coisas (POST/PUT/DELETE) vindo de outro site aberto no navegador: recusa.
    if (!['GET', 'HEAD'].includes(req.method) && !origemLocal(req)) return json(res, 403, { erro: 'Acesso negado.' });

    // Superfícies desktop-only bloqueadas no modo servidor Linux
    if (MODO_SERVIDOR) {
      const desktopOnlyPost =
        (req.method === 'POST' && (
          rota === '/api/thumbs/abrir' ||
          rota === '/api/abrir-link' ||
          rota === '/api/saude/consertar' ||
          rota === '/api/ias/instalar' ||
          rota === '/api/ias/atualizar' ||
          rota.startsWith('/api/atualizacao/')
        ));
      if (desktopOnlyPost) {
        return json(res, 403, { erro: 'Ação disponível apenas no modo desktop; gerenciado pelo container imobOS no servidor.' });
      }
    }

    // área YouTube: /api/youtube/* (com token de sessão) e /oauth/callback (volta do login do Google)
    if (await youtube.tratar(req, res, url)) return;
    // tela Atualizações: /api/atualizacao/*
    if (await atualizacoes.tratar(req, res, url)) return;
    // telas Saúde do programa e Assistentes de IA: /api/saude/*, /api/oficina, /api/boas-vindas, /api/ias/*
    if (await saude.tratar(req, res, url) || await contasIA.tratar(req, res, url)) return;

    // página principal com o token de sessão da API local do YouTube embutido
    if ((rota === '/' || rota === '/index.html') && req.method === 'GET') {
      if (!hostPermitido(req)) { res.writeHead(403); return res.end(); }
      const html = (await fsp.readFile(path.join(AQUI, 'publico', 'index.html'), 'utf8')).replace('__VOLKTRA_SESSAO__', SESSAO);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }

    // janela do programa: "estou aberta" a cada 4 s / "saí" (fechou ou recarregou)
    if (rota === '/api/janela/sinal' && req.method === 'POST') { if (!hostPermitido(req)) { res.writeHead(403); return res.end(); } if (!MODO_SERVIDOR) { vigia?.sinal(); marcarFoco(url.searchParams.get('foco') === '1'); } res.writeHead(204); return res.end(); }
    if (rota === '/api/janela/saiu' && req.method === 'POST') { if (!hostPermitido(req)) { res.writeHead(403); return res.end(); } if (!MODO_SERVIDOR) vigia?.saiu(); res.writeHead(204); return res.end(); }
    // link externo clicado dentro da janela do programa: abre no navegador do usuário (onde ele já está logado)
    if (rota === '/api/abrir-link' && req.method === 'POST') {
      if (!hostPermitido(req) || req.headers['x-volktra-sessao'] !== SESSAO) return json(res, 403, { erro: 'Acesso negado.' });
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      let u; try { u = new URL(String(d.url || '')); } catch { return json(res, 400, { erro: 'Endereço inválido.' }); }
      if (!['http:', 'https:'].includes(u.protocol)) return json(res, 400, { erro: 'Endereço inválido.' });
      abrirNoNavegadorPadrao(u.href);
      return json(res, 200, { ok: true });
    }
    if (rota === '/icone') {
      const png = path.join(AQUI, 'icone.png');
      return enviarArquivo(req, res, fs.existsSync(png) ? png : path.join(AQUI, 'logo.jpg'));
    }

    // pasta principal (a interface mostra os caminhos a partir dela; em servidor não expõe caminho absoluto)
    if (rota === '/api/info' && req.method === 'GET') {
      if (MODO_SERVIDOR) return json(res, 200, { raiz: '/studio/', projetos: '/studio/projetos/', modoServidor: true });
      return json(res, 200, { raiz: RAIZ + path.sep, projetos: PROJETOS + path.sep });
    }

    // ---------- limpar arquivos temporários (interface\limpeza.mjs) ----------
    // POST /api/limpeza/medir = mede quanto dá para liberar (nada é apagado) · POST /api/limpeza/limpar = apaga o que foi medido
    // · GET /api/limpeza = andamento e resultado. Rodam por trás: a tela pergunta de tempos em tempos e mostra a barra.
    if (rota === '/api/limpeza' && req.method === 'GET') return json(res, 200, limpeza.andamento());
    if (rota === '/api/limpeza/medir' && req.method === 'POST') return json(res, 200, limpeza.medir());
    if (rota === '/api/limpeza/limpar' && req.method === 'POST') {
      try { return json(res, 200, limpeza.limpar()); } catch (e) { return json(res, 409, { erro: e.message }); }
    }

    // ---------- API: biblioteca de fontes ----------
    if (rota === '/api/fontes' && req.method === 'GET') return json(res, 200, listarFontes());
    // temas da legenda (cores + jeito de destacar a palavra falada) — motor\temas.mjs
    // Kit Premium: está instalado? (a tela mostra o selo e esconde o que depende dele)
    if (rota === '/api/premium' && req.method === 'GET') return json(res, 200, { instalado: temPremium(), kit: infoKit() });
    // modelos prontos do kit: ?tipo=edicao (premium\\modelos, por área) | carrossel | thumbnail (premium\\carrossel)
    if (rota === '/api/modelos' && req.method === 'GET') {
      const tipo = url.searchParams.get('tipo') || 'edicao';
      const lista = tipo === 'edicao' ? listarJsonKit('modelos') : listarJsonKit('carrossel').filter((m) => m.tipo === tipo);
      return json(res, 200, { modelos: lista });
    }
    // banco de ganchos e chamadas finais do kit (menu Roteiro)
    if (rota === '/api/ganchos' && req.method === 'GET') return json(res, 200, lerJsonKit('ganchos.json') || { ganchos: [], chamadas: [] });
    if (rota === '/api/temas' && req.method === 'GET') return json(res, 200, { temas: TEMAS, padrao: TEMA_PADRAO });
    // paletas do vídeo animado (motor\visuais.mjs)
    if (rota === '/api/visuais' && req.method === 'GET') {
      const v = await visuais();
      // estilos excluídos pelo usuário (Estilos de vídeo → 🗑) não vão para a tela; a lista deles vai junto para esconder os cartões fixos
      const excluidos = [...estilosExcluidos()].filter((id) => id !== v.ESTILO_PADRAO);
      const estilos = Object.fromEntries(Object.entries(v.ESTILOS).filter(([id]) => !excluidos.includes(id)));
      return json(res, 200, { paletas: v.PALETAS, padrao: v.PALETA_PADRAO, estilos, excluidos, estiloPadrao: v.ESTILO_PADRAO, transicoes: v.TRANSICOES });
    }

    // ---------- API: perfis de canal (roteiro + vídeo; interface/perfis.mjs) ----------
    if (await perfis.rotas(req, res, rota, url, { json, lerCorpo })) return;
    // ---------- API: gerador de roteiro (o roteiro não é guardado; o texto só volta para a tela) ----------
    if (rota === '/api/roteiro' && req.method === 'POST') {
      // resposta em NDJSON ao vivo: uma linha por evento (etapa / texto / fim / erro)
      const d = JSON.parse(await lerCorpo(req, 100_000));
      let matar = null, respondeu = false;
      res.on('close', () => { if (!respondeu) matar?.(); }); // fechou a tela/cancelou = para o Claude
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      const enviar = (ev) => { if (!res.writableEnded) res.write(JSON.stringify(ev) + '\n'); };
      try { const texto = await gerarRoteiro(d, (m) => { matar = m; }, enviar); respondeu = true; enviar({ tipo: 'fim', texto }); }
      catch (e) { respondeu = true; enviar({ tipo: 'erro', erro: e.message }); }
      return res.end();
    }
    // ---------- API: fila na nuvem (resumo e enfileiramento em lote) ----------
    if (rota === '/api/fila' && req.method === 'GET') {
      return json(res, 200, { modoServidor: MODO_SERVIDOR, ...editor.resumoFila() }, { 'Cache-Control': 'no-store' });
    }
    if (rota === '/api/fila/lote' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 50_000)) || '{}');
      const modelo = String(d.modelo || '');
      let ids = Array.isArray(d.ids) ? d.ids.map((x) => slug(String(x || ''))).filter(Boolean).slice(0, 20) : [];
      if (d.todosPendentes) {
        const pendentes = [];
        try {
          for (const ent of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
            if (!ent.isDirectory() || !ent.name.startsWith('video-')) continue;
            const id = ent.name.slice('video-'.length);
            const pasta = pastaDoProjeto(id);
            const arqPedido = path.join(pasta, 'pedido.json');
            if (!fs.existsSync(arqPedido)) continue;
            let ped = {}; try { ped = JSON.parse(fs.readFileSync(arqPedido, 'utf8')); } catch { continue; }
            const ed = editor.estado(id);
            if (ed && ['editando', 'na-fila'].includes(ed.status)) continue;
            const temSaida = fs.existsSync(path.join(pasta, arquivoFinal(ped)));
            if (!temSaida && ped.status === 'aguardando') pendentes.push(id);
          }
        } catch {}
        ids = [...new Set([...ids, ...pendentes])].slice(0, 20);
      }
      const enfileirados = [], erros = [];
      for (const id of ids) {
        try {
          editor.iniciar(id, '', modelo);
          enfileirados.push(id);
        } catch (e) {
          erros.push({ id, erro: e.message });
        }
      }
      return json(res, 200, { enfileirados, erros, fila: editor.resumoFila() });
    }
    // ---------- API: transformar roteiro gerado em projeto (animado ou carrossel) ----------
    if (rota === '/api/roteiro/para-projeto' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 120_000)) || '{}');
      const roteiro = String(d.roteiro || '').trim();
      if (!roteiro) return json(res, 400, { erro: 'O roteiro está vazio.' });
      const destino = d.destino === 'carrossel' ? 'carrossel' : 'animado';
      const matchTitulo = roteiro.match(/^T[ÍI]TULO:\s*(.+)$/im);
      const primeiraLinha = roteiro.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || 'Novo projeto';
      const titulo = String(d.titulo || matchTitulo?.[1] || primeiraLinha).trim().slice(0, 80);
      const baseSlug = (slug(titulo) || destino).slice(0, 40).replace(/-+$/, '');
      const id = `${baseSlug}-${Date.now().toString(36).slice(-5)}`;
      const pasta = pastaDoProjeto(id);
      const { PALETAS, ESTILOS, ESTILO_PADRAO } = await visuais();
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const visualOk = PALETAS[d.visual] ? d.visual : 'volktra';
      const estiloOk = d.estilo && d.estilo !== 'livre' && ESTILOS[d.estilo] ? d.estilo : ESTILO_PADRAO;
      const pedido = {
        titulo,
        id,
        formato: destino,
        orientacao: destino === 'carrossel' ? 'vertical' : (d.orientacao === 'horizontal' ? 'horizontal' : 'vertical'),
        roteiro,
        musica: null,
        plataformas: [],
        ...(destino === 'carrossel' ? {
          tipo: 'carrossel',
          formatoPost: d.formatoCarrossel === 'stories' ? 'stories' : 'feed',
          visual: visualOk,
          slides: ['auto', '5', '7', '10'].includes(String(d.slides)) ? String(d.slides) : 'auto',
          fonteTitulo: null,
          perfil: String(d.perfil || '').trim().slice(0, 40),
          chamadaFinal: '',
          materiais: [],
        } : {
          estilo: estiloOk,
          visual: visualOk,
          materiais: [],
        }),
        videos: [],
        narracao: null,
        status: 'aguardando',
        criadoEm: new Date().toISOString(),
      };
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      await fsp.writeFile(path.join(pasta, 'roteiro.txt'), roteiro, 'utf8');
      let edicao = null;
      if (d.iniciar !== false) {
        try { edicao = editor.iniciar(id, '', String(d.modelo || '')); }
        catch (e) { edicao = { status: 'erro', erro: e.message }; }
      }
      return json(res, 201, { id, pasta: `video-${id}`, titulo, destino, edicao });
    }
    // ---------- API: criar e enfileirar carrosséis em lote (1 tema por linha, até 10) ----------
    if (rota === '/api/carrossel/lote' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 100_000)) || '{}');
      const temas = (Array.isArray(d.temas) ? d.temas : [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .slice(0, 10);
      if (!temas.length) return json(res, 400, { erro: 'Informe pelo menos 1 tema (um por linha).' });
      const { PALETAS } = await visuais();
      const visualOk = PALETAS[d.visual] ? d.visual : 'volktra';
      const fonteOk = nomeSeguro(d.fonte) && fs.existsSync(path.join(PASTA_FONTES, nomeSeguro(d.fonte))) ? nomeSeguro(d.fonte) : null;
      const slidesOk = ['auto', '5', '7', '10'].includes(String(d.slides)) ? String(d.slides) : 'auto';
      const formatoPost = d.formatoCarrossel === 'stories' ? 'stories' : 'feed';
      const perfilTxt = String(d.perfil || '').trim().slice(0, 40);
      const chamadaFinal = String(d.chamada || '').trim().slice(0, 120);
      const criados = [];
      for (const [idx, tema] of temas.entries()) {
        const titulo = tema.slice(0, 80);
        const baseSlug = (slug(titulo) || 'carrossel').slice(0, 36).replace(/-+$/, '');
        const id = `${baseSlug}-${(Date.now() + idx).toString(36).slice(-5)}`;
        const pasta = pastaDoProjeto(id);
        await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
        const roteiro = [
          `Assunto do carrossel: ${tema}`,
          `- Capa forte e direta sobre "${tema}"`,
          '- Desenvolva os pontos principais de forma clara e objetiva (um por slide)',
          '- Inclua dica prática ou exemplo real aplicável',
          chamadaFinal ? `- Final: ${chamadaFinal}` : '- Final pedindo para salvar, compartilhar e comentar',
        ].join('\n');
        const pedido = {
          titulo,
          id,
          formato: 'carrossel',
          orientacao: 'vertical',
          roteiro,
          musica: null,
          plataformas: [],
          tipo: 'carrossel',
          formatoPost,
          visual: visualOk,
          slides: slidesOk,
          fonteTitulo: fonteOk,
          perfil: perfilTxt,
          chamadaFinal,
          materiais: [],
          videos: [],
          narracao: null,
          status: 'aguardando',
          criadoEm: new Date().toISOString(),
        };
        await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
        await fsp.writeFile(path.join(pasta, 'roteiro.txt'), roteiro, 'utf8');
        let status = 'aguardando', erro = null;
        if (d.iniciar !== false) {
          try { editor.iniciar(id, '', String(d.modelo || '')); status = 'na-fila'; }
          catch (e) { erro = e.message; }
        }
        criados.push({ id, titulo, pasta: `video-${id}`, status, erro });
      }
      return json(res, 201, { total: criados.length, criados, fila: editor.resumoFila() });
    }
    // enviar uma fonte: PUT /api/fontes?nome=MinhaFonte.ttf (corpo = arquivo)
    if (rota === '/api/fontes' && req.method === 'PUT') {
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !['.ttf', '.otf'].includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um arquivo .ttf ou .otf.' });
      const destino = path.join(PASTA_FONTES, nome);
      if (fs.existsSync(destino)) return json(res, 409, { erro: `Já existe ${nome} na biblioteca.` });
      const corpo = Buffer.from(await lerCorpo(req, 30_000_000, true));
      fs.mkdirSync(PASTA_FONTES, { recursive: true });
      const temp = destino + '.parcial';
      await fsp.writeFile(temp, corpo);
      try { lerNomes(temp); } catch (e) { await fsp.rm(temp, { force: true }); return json(res, 400, { erro: `Arquivo não é uma fonte válida (${e.message}).` }); }
      await fsp.rename(temp, destino);
      registrar(nome, { origem: 'Enviada por você', licenca: 'confira se a licença permite uso em vídeo', enviadaEm: new Date().toISOString() });
      return json(res, 200, { ok: true, arquivo: nome });
    }
    // baixar do Google Fonts: POST /api/fontes/google { familia, peso }
    if (rota === '/api/fontes/google' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      try { return json(res, 200, { ok: true, arquivo: await baixarGoogle(d.familia, d.peso) }); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    if (rota === '/api/fontes/abrir' && req.method === 'POST') { exec(`explorer "${PASTA_FONTES}"`, { windowsHide: true }); return json(res, 200, { ok: true }); }
    let mf = rota.match(/^\/fontes\/([^/]+)$/);
    if (mf && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(mf[1]));
      if (!nome || !['.ttf', '.otf'].includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, path.join(PASTA_FONTES, nome));
    }

    // ---------- API: biblioteca de sons (tela "Sons e músicas"; motor\sons.mjs + efeitos.mjs + musica.mjs) ----------
    if (rota === '/api/sons' && req.method === 'GET') {
      const url = (s) => `/biblioteca-sons/${s.arquivo.split('/').map(encodeURIComponent).join('/')}`;
      const meus = lerBiblioteca().map((s) => ({ ...s, url: url(s) }));
      return json(res, 200, {
        musicas: [
          ...Object.entries(MUSICAS_PROGRAMA).map(([id, m]) => ({ id, nome: m.nome, desc: m.desc, programa: true, url: `/musicas/${id}.mp3` })),
          ...meus.filter((s) => s.tipo === 'musica'),
        ],
        efeitos: [
          ...Object.entries(EFEITOS).map(([id, desc]) => ({ id, nome: id, desc, programa: true, url: `/efeitos/${id}.mp3` })),
          ...meus.filter((s) => s.tipo === 'efeito'),
        ],
        limites: LIMITES_SONS, extensoes: EXT_SONS,
      });
    }
    // importar: PUT /api/sons?nome=arquivo.mp3&tipo=auto|efeito|musica[&rotulo=Nome bonito] (corpo = arquivo)
    if (rota === '/api/sons' && req.method === 'PUT') {
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !EXT_SONS.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: `Envie um arquivo de áudio (${EXT_SONS.join(' ')}).` });
      const dir = path.join(PASTA_SONS, '.importando'); fs.mkdirSync(dir, { recursive: true });
      const temp = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(nome).toLowerCase()}`);
      try {
        await receberArquivo(req, temp, { limite: 300_000_000, msgLimite: 'Arquivo grande demais (máximo 300 MB).' });
        const s = await importarSom(temp, { nomeOriginal: nome, tipo: url.searchParams.get('tipo') || 'auto', nome: url.searchParams.get('rotulo') || undefined });
        console.log(`[sons] importado ${s.id} (${s.tipo})`);
        return json(res, 200, { ok: true, som: s });
      } catch (e) { return json(res, 400, { erro: e.message }); }
      finally { fsp.rm(temp, { force: true }).catch(() => {}); }
    }
    if (rota === '/api/sons/abrir' && req.method === 'POST') {
      fs.mkdirSync(PASTA_SONS, { recursive: true });
      exec(`explorer "${PASTA_SONS}"`, { windowsHide: true }); return json(res, 200, { ok: true });
    }
    let msom = rota.match(/^\/api\/sons\/([a-z0-9-]{1,60})$/);
    // POST /api/sons/<id> { nome, volume, licenca } — muda os dados de um som seu (o id não muda: os vídeos usam o id)
    if (msom && req.method === 'POST') {
      try { return json(res, 200, { ok: true, som: atualizarSom(msom[1], JSON.parse(await lerCorpo(req))) }); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    // DELETE /api/sons/<id> — o arquivo vai para a Lixeira do Windows
    if (msom && req.method === 'DELETE') {
      try {
        const arq = tirarDoCatalogo(msom[1]);
        const lixeira = await paraLixeira([arq]);
        console.log(`[sons] ${msom[1]} → ${lixeira ? 'Lixeira' : 'apagado'}`);
        return json(res, 200, { ok: true, lixeira });
      } catch (e) { return json(res, 400, { erro: e.message }); }
    }
    msom = rota.match(/^\/biblioteca-sons\/(efeitos|musicas)\/([^/]+)$/);
    if (msom && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(msom[2]));
      if (!nome || !EXT_SONS.includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, path.join(PASTA_SONS, msom[1], nome));
    }

    // ---------- API: aprimorador de voz ----------
    if (rota === '/api/vozes' && req.method === 'GET') return json(res, 200, await listarVozes());
    // cria voz-<nome> (se o nome já existe, vira voz-<nome>-2, -3…)
    if (rota === '/api/vozes' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      const titulo = String(d.titulo || '').trim();
      const base = slug(titulo);
      if (!base) return json(res, 400, { erro: 'Dê um nome para a narração.' });
      const id = idLivre(base, (x) => fs.existsSync(pastaDaVoz(x)));
      const pasta = pastaDaVoz(id);
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      await fsp.writeFile(path.join(pasta, 'voz.json'), JSON.stringify({ titulo, id, original: null, status: 'enviando', criadoEm: new Date().toISOString() }, null, 1), 'utf8');
      return json(res, 201, { id, pasta: `projetos\\voz-${id}` });
    }
    // envio da narração original: PUT /api/vozes/<id>/arquivo?nome=minha-voz.mp3
    let mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/arquivo$/);
    if (mv && req.method === 'PUT') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !EXT_AUDIO.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um áudio (MP3, WAV, M4A, OGG, FLAC).' });
      if (/^(voz_aprimorada|original_cortado)\./i.test(nome)) return json(res, 400, { erro: 'Renomeie o arquivo (esse nome é o do resultado).' });
      const destino = path.join(pasta, nome);
      await receberArquivo(req, destino);
      const info = await lerInfoVoz(pasta);
      Object.assign(info, { original: nome, status: 'aguardando' });
      await fsp.writeFile(path.join(pasta, 'voz.json'), JSON.stringify(info, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }
    // aprimorar (pode repetir com outros ajustes sem reenviar): POST /api/vozes/<id>/aprimorar { ruido, estilo, ambiente, tom, ... }
    mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/aprimorar$/);
    if (mv && req.method === 'POST') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      const info = await lerInfoVoz(pasta);
      if (!info.original) return json(res, 400, { erro: 'Envie o áudio primeiro.' });
      if (vozesOcupadas.has(pasta)) return json(res, 409, { erro: 'Essa narração já está sendo aprimorada. Espere terminar.' });
      vozesOcupadas.add(pasta);
      try { return json(res, 200, await aprimorarVoz(pasta, info.original, JSON.parse(await lerCorpo(req) || '{}'))); }
      catch (e) { return json(res, 500, { erro: e.message }); }
      finally { vozesOcupadas.delete(pasta); }
    }
    mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/abrir$/);
    if (mv && req.method === 'POST') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      exec(`explorer "${pasta}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }
    // ouvir/baixar: GET /vozes/<id>/<arquivo de áudio>
    mv = rota.match(/^\/vozes\/([a-z0-9-]+)\/([^/]+)$/);
    if (mv && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(mv[2]));
      if (!nome || !EXT_AUDIO.includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      // nome que começa com "voz-gerada" = o pedido do vídeo sabe que a voz é de IA (pedido.vozGerada), mesmo baixada e anexada à mão
      const gerada = (await lerInfoVoz(pastaDaVoz(mv[1]))).gerada === true ? 'voz-gerada-' : '';
      const baixar = url.searchParams.has('baixar') ? (nome.startsWith('voz_aprimorada') ? `${gerada}${mv[1]}-aprimorada${path.extname(nome)}` : gerada && nome.startsWith('voz_gerada') ? `${gerada}${mv[1]}${path.extname(nome)}` : nome) : null;
      return enviarArquivo(req, res, path.join(pastaDaVoz(mv[1]), nome), baixar);
    }

    // ---------- API ----------
    if (rota === '/api/projetos' && req.method === 'GET') {
      return json(res, 200, await listarProjetos());
    }

    // cria a pasta video-<nome> e grava pedido.json + roteiro.txt
    if (rota === '/api/projetos' && req.method === 'POST') {
      const dados = JSON.parse(await lerCorpo(req));
      const { PALETAS, ESTILOS, ESTILO_PADRAO, TRANSICOES } = await visuais();
      const titulo = String(dados.titulo || '').trim();
      const id = slug(titulo);
      if (!id) return json(res, 400, { erro: 'Dê um nome para o vídeo.' });
      if (!['somente-video', 'video-narracao', 'tutorial', 'animado', 'cortes', 'carrossel'].includes(dados.formato))
        return json(res, 400, { erro: 'Escolha o formato da edição.' });
      // estilo/transição que este servidor não conhece = servidor aberto antes de o estilo existir:
      // avisar em vez de trocar escondido pelo padrão (foi o que aconteceu com video-iphone/iphone3 em 11/11/2026)
      if (dados.formato === 'animado' && dados.estilo && dados.estilo !== 'livre' && !ESTILOS[dados.estilo])
        return json(res, 400, { erro: `O estilo "${dados.estilo}" é novo e este servidor foi aberto antes dele existir. Feche a janela do imobOS Studio, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.` });
      if (dados.formato === 'carrossel' && dados.visual && !PALETAS[dados.visual])
        return json(res, 400, { erro: 'Essa paleta de cores é nova e o imobOS Studio foi aberto antes dela existir. Feche a janela, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.' });
      if (dados.formato === 'animado' && dados.transicao && !TRANSICOES[dados.transicao])
        return json(res, 400, { erro: `A transição "${dados.transicao}" é nova e este servidor foi aberto antes dela existir. Feche a janela do imobOS Studio, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.` });
      const pasta = pastaDoProjeto(id);
      // "continuar": o projeto foi criado antes para baixar o vídeo pelo link; agora grava o pedido final mantendo o vídeo
      let existente = null, retomada = false;
      if (fs.existsSync(pasta)) {
        try { existente = JSON.parse(fs.readFileSync(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
        // envio que caiu no meio: o mesmo formulário enviado de novo continua de onde parou (só vão os arquivos que faltam)
        if (dados.continuarEnvio && existente?.status === 'enviando') retomada = true;
        else if (!(dados.continuar && existente?.link)) return json(res, 409, existente?.status === 'enviando'
          ? { erro: `O envio de "${existente.titulo || id}" não terminou. Continue ou exclua ele em Meus vídeos, ou use outro nome.` }
          : { erro: `Já existe a pasta video-${id}. Use outro nome.` });
      }
      let layout = null;
      if (dados.formato === 'cortes' && dados.layout) { try { layout = normalizarLayout(dados.layout); } catch (e) { return json(res, 400, { erro: e.message }); } }
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const pedido = {
        titulo, id, formato: dados.formato,
        // vertical = 9:16 1080x1920 (Shorts/Reels/TikTok/Kwai) · horizontal = 16:9 1920x1080 (YouTube longo)
        orientacao: dados.orientacao === 'horizontal' && !['cortes', 'carrossel'].includes(dados.formato) ? 'horizontal' : 'vertical',
        roteiro: String(dados.roteiro || ''),
        musica: dados.musica || null,
        // modelo pronto do Kit Premium (premium\\modelos\\<id>.json ou premium\\carrossel\\<id>.json): o Claude usa como base
        ...(/^[a-z0-9-]{1,40}$/.test(String(dados.modelo || '')) && temPremium() && (fs.existsSync(path.join(PASTA_PREMIUM, 'modelos', dados.modelo + '.json')) || fs.existsSync(path.join(PASTA_PREMIUM, 'carrossel', dados.modelo + '.json'))) ? { modelo: dados.modelo } : {}),
        plataformas: Array.isArray(dados.plataformas) ? dados.plataformas : [],
        // legenda: { ativa, fonte (arquivo em fontes\), y (px na saída; null = padrão), tamanho (% do aprovado),
        //            tema + cores mudadas (estilo, cor, destaque, contorno, caixaTexto, maiusculas) — motor\temas.mjs }
        legenda: (() => {
          const l = dados.legenda || {};
          const fonte = nomeSeguro(l.fonte) && fs.existsSync(path.join(PASTA_FONTES, nomeSeguro(l.fonte))) ? nomeSeguro(l.fonte) : FONTE_PADRAO;
          const maxY = dados.orientacao === 'horizontal' ? 1080 : 1920;
          const y = Number.isFinite(+l.y) && l.y !== null && l.y !== '' ? Math.round(Math.min(maxY - 40, Math.max(40, +l.y))) : null;
          const tamanho = Math.round(Math.min(150, Math.max(60, +l.tamanho || 100)));
          return { ativa: l.ativa !== false, fonte, y, tamanho, ...limparTema(l), ...(l.personagens === false ? { personagens: false } : {}), ...(l.nomes === true ? { nomes: true } : {}) };
        })(),
        // só no tutorial: passos, de onde vem a fala, efeitos escolhidos e a chamada do final
        ...(dados.formato === 'tutorial' ? {
          tipo: 'tutorial',
          passos: (Array.isArray(dados.passos) ? dados.passos : []).map(String).filter((p) => p.trim()),
          fala: ['nenhuma', 'narracao', 'gravacao'].includes(dados.fala) ? dados.fala : 'nenhuma',
          efeitos: Array.isArray(dados.efeitos) ? dados.efeitos.map(String) : [],
          chamadaFinal: String(dados.chamadaFinal || ''),
        } : {}),
        // só no vídeo animado (feito do zero): fala, paleta, duração, chamada e materiais de apoio (opcionais)
        ...(dados.formato === 'animado' ? {
          tipo: 'animado',
          fala: ['narracao', 'personagens'].includes(dados.fala) ? 'narracao' : 'nenhuma',
          // várias vozes (história com personagens): quem é quem; os áudios chegam depois (tipo=voz) → motor\personagens.mjs monta a narração
          ...(dados.fala === 'personagens' ? { personagens: personagensDoPedido(dados.personagens) } : {}),
          // estilo de edição (motor\visuais.mjs) — o estilo traz paleta, fontes e transições próprias e guia o vídeo;
          // o que o roteiro pedir a mais também entra. 'livre' = sem estilo fixo: o vídeo segue o roteiro (skill video-animado)
          estilo: dados.estilo === 'livre' || ESTILOS[dados.estilo] ? dados.estilo : ESTILO_PADRAO,
          visual: PALETAS[dados.visual] ? dados.visual : null,
          transicao: TRANSICOES[dados.transicao] ? dados.transicao : null, // null = a do estilo
          duracao: ['auto', '30', '60', '90', '180'].includes(String(dados.duracao)) ? String(dados.duracao) : 'auto',
          chamadaFinal: String(dados.chamadaFinal || ''),
          // elementos 3D (three.js): nenhum | auto (o Claude decide pelo roteiro) | destaques (1–3 cenas) | muito
          tresD: ['nenhum', 'auto', 'destaques', 'muito'].includes(dados.tresD) ? dados.tresD : 'auto',
          // estilo Livre: os momentos que o usuário marcou na tela ([de–até] o que acontece), executados à risca
          ...(dados.estilo === 'livre' && Array.isArray(dados.momentos) ? { momentos: dados.momentos.slice(0, 40).map((x) => ({ de: String(x?.de || '').trim().slice(0, 8), ate: String(x?.ate || '').trim().slice(0, 8), texto: String(x?.texto || '').trim().slice(0, 400) })).filter((x) => x.texto) } : {}),
          materiais: [],
          apresentador: [], // poses do personagem do usuário (materiais\apresentador\)
        } : {}),
        // somente vídeo (fala para a câmera): cortar pausas, "éé" e repetições (motor\enxugar.mjs) — nao | sim | zoom (jump cut com zoom)
        ...(dados.formato === 'somente-video' ? { enxugar: ['sim', 'zoom'].includes(dados.enxugar) ? dados.enxugar : 'nao' } : {}),
        // "Pessoa na câmera" (Editar novo vídeo): trocar o fundo / esconder o rosto → o app roda motor\fundo.mjs antes do Claude
        ...(['somente-video', 'video-narracao'].includes(dados.formato) && dados.fundoNovo ? (() => {
          const tipo = ['volktra', 'preto', 'desfocado'].includes(dados.fundoNovo.tipo) ? dados.fundoNovo.tipo : false;
          const rosto = ['mosaico', 'borrao'].includes(dados.fundoNovo.rosto) ? dados.fundoNovo.rosto : false;
          return tipo || rosto ? { fundoNovo: { tipo, rosto } } : {};
        })() : {}),
        // "Recortar uma área do vídeo" (Editar novo vídeo): usa só essa parte do quadro (0–1) → edicao.json "recorte" + "encaixe"
        ...(['somente-video', 'video-narracao'].includes(dados.formato) && dados.recorte ? (() => {
          const c = (v) => Math.min(1, Math.max(0, Number(v) || 0)), r = dados.recorte;
          const x = c(r.x), y = c(r.y), w = Math.min(1 - x, c(r.w)), h = Math.min(1 - y, c(r.h));
          return w >= 0.03 && h >= 0.03 ? { recorte: { x: +x.toFixed(4), y: +y.toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4), encaixe: r.encaixe === 'fundo-borrado' ? 'fundo-borrado' : 'cortar' } } : {};
        })() : {}),
        // webcam por cima (picture-in-picture, editar.mjs): "acompanhar" = vídeo inteiro no mesmo tempo · "loop" = clipe curto repetindo.
        // O arquivo chega depois por PUT /api/projetos/<id>/webcam (rota própria) → pedido.webcam.arquivo
        ...(['somente-video', 'video-narracao', 'tutorial', 'animado'].includes(dados.formato) && dados.webcam ? (() => {
          const w = dados.webcam;
          return { webcam: {
            arquivo: null,
            modo: w.modo === 'loop' ? 'loop' : 'acompanhar',
            posicao: ['sup-dir', 'sup-esq', 'inf-dir', 'inf-esq'].includes(w.posicao) ? w.posicao : 'sup-dir',
            formato: ['retangulo', 'original', 'quadrado', 'circulo'].includes(w.formato) ? w.formato : 'retangulo',
            tamanho: Math.round(Math.min(60, Math.max(15, +w.tamanho || 36))),
            borda: w.borda === false ? false : /^#[0-9a-f]{6}$/i.test(String(w.borda)) ? String(w.borda) : '#FFFFFF',
            som: w.som === true,
            ajuste: Math.max(-600, Math.min(600, +w.ajuste || 0)),
          } };
        })() : {}),
        // cortes: vídeo longo → vários curtos 9:16 (motor\cortes.mjs)
        ...(dados.formato === 'cortes' ? {
          tipo: 'cortes',
          // "melhores" = MELHORES MOMENTOS: cada corte junta vários trechos do vídeo inteiro (1–3 vídeos de 30/60/90 s)
          modo: dados.modo === 'melhores' ? 'melhores' : 'separados',
          quantidade: dados.modo === 'melhores' ? (['1', '2', '3'].includes(String(dados.quantidade)) ? String(dados.quantidade) : '1')
            : ['auto', '3', '5', '8', '10', '15', '20', '30'].includes(String(dados.quantidade)) ? String(dados.quantidade) : 'auto',
          duracaoCorte: dados.modo === 'melhores' ? (['30', '60', '90'].includes(String(dados.duracaoCorte)) ? String(dados.duracaoCorte) : '60')
            : ['auto', '30', '60', '90'].includes(String(dados.duracaoCorte)) ? String(dados.duracaoCorte) : 'auto',
          chat: dados.chat !== false, // usar o chat da live (YouTube/Twitch) como sinal de momento bom
          revisar: dados.revisar !== false, // o Claude escolhe os trechos e PARA: o usuário revisa na tela e gera (interface\revisao.mjs)
          seguirRosto: dados.seguirRosto !== false, // layout Normal: o 9:16 segue o rosto de quem fala (motor\rosto.mjs)
          enxugar: ['nao', 'sim', 'zoom'].includes(dados.enxugar) ? dados.enxugar : 'sim',
          chamadaFinal: String(dados.chamadaFinal || ''),
          // live com webcam: onde está a cam/o jogo no original, layout 9:16 e lugar da legenda (motor\layout.mjs)
          layout,
        } : {}),
        // carrossel / post em imagens (motor\carrossel.mjs)
        ...(dados.formato === 'carrossel' ? {
          tipo: 'carrossel',
          formatoPost: dados.formatoPost === 'stories' ? 'stories' : 'feed',
          visual: PALETAS[dados.visual] ? dados.visual : 'volktra',
          slides: ['auto', '5', '7', '10'].includes(String(dados.slides)) ? String(dados.slides) : 'auto',
          fonteTitulo: nomeSeguro(dados.fonteTitulo) && fs.existsSync(path.join(PASTA_FONTES, nomeSeguro(dados.fonteTitulo))) ? nomeSeguro(dados.fonteTitulo) : null,
          perfil: String(dados.perfil || '').trim().slice(0, 40),
          chamadaFinal: String(dados.chamadaFinal || ''),
          materiais: [],
        } : {}),
        videos: [], narracao: null,
        status: 'enviando',
        criadoEm: new Date().toISOString(),
      };
      if (existente && !retomada) Object.assign(pedido, { videos: existente.videos || [], link: existente.link, origem: existente.origem || null, trecho: existente.trecho || null, criadoEm: existente.criadoEm || pedido.criadoEm, ...(existente.aovivo ? { aovivo: existente.aovivo } : {}) });
      // o que a tela vai mandar, já com o nome que cada arquivo terá no disco (sem repetir e sem nome de resultado do programa)
      const arquivos = nomesDoPedido(dados.arquivos, nomeSeguro);
      if (arquivos.length) pedido.arquivos = arquivos;
      if (arquivos.some((a) => ['narracao', 'voz'].includes(a.tipo) && /^voz[-_]gerada/i.test(a.nome || a.salvo))) pedido.vozGerada = true; // menu Gerar voz: a legenda do post avisa que a voz é de IA
      if (retomada) { pedido.criadoEm = existente.criadoEm || pedido.criadoEm; for (const a of arquivos) if (chegou(pasta, a)) anotar(pedido, a.tipo, a.salvo); }
      // marca (Brand Kit): a escolhida no formulário ('' = nenhuma); sem o campo, vale a padrão
      noPedido(pedido, dados.marca !== undefined ? String(dados.marca) : (await import('../motor/marca.mjs')).marcaPadrao()?.id, { FONTE_PADRAO });
      // perfil de canal escolhido no formulário: grava no pedido e copia os arquivos fixos (webcam do canal, mascote, logo...)
      if (dados.perfilCanal) aplicarNoPedido(pedido, String(dados.perfilCanal), pasta, { temWebcam: !!dados.webcam });
      if (dados.anexosLoteId) {
        const resAn = await fabrica.aplicarAnexosAoProjeto(String(dados.anexosLoteId), pasta, pedido, { tituloFinal: pedido.titulo });
        if (resAn) {
          pedido.temBookTexto = Boolean(resAn.temTextoBook);
          if (resAn.driveCriativo) pedido.driveCriativo = resAn.driveCriativo;
        }
      }
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      await fsp.writeFile(path.join(pasta, 'roteiro.txt'), pedido.roteiro, 'utf8');
      return json(res, 201, { id, pasta: `projetos\\video-${id}`, arquivos: arquivos.map((a) => ({ ...a, chegou: retomada && chegou(pasta, a) })) });
    }

    // quem fala no roteiro (tela Vídeo animado, "Várias vozes"): POST { roteiro } → { personagens: [{ id, nome, falas }] }
    if (rota === '/api/personagens/roteiro' && req.method === 'POST')
      return json(res, 200, { personagens: nomesNoRoteiro(String(JSON.parse(await lerCorpo(req)).roteiro || '')).slice(0, 12) });
    // envio de arquivo: PUT /api/projetos/<id>/arquivo?nome=x.mp4&tipo=video|narracao|voz|material  (corpo = arquivo bruto)
    // material = imagem de apoio do vídeo animado → video-<id>\materiais\
    let m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/arquivo$/);
    if (m && req.method === 'PUT') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      let nome = nomeSeguro(url.searchParams.get('nome'));
      const tipo = ['narracao', 'voz', 'material', 'apresentador'].includes(url.searchParams.get('tipo')) ? url.searchParams.get('tipo') : 'video';
      if (!nome) return json(res, 400, { erro: 'Nome de arquivo inválido.' });
      const ext = path.extname(nome).toLowerCase();
      const permitidas = tipo === 'video' ? EXT_VIDEO : ['material', 'apresentador'].includes(tipo) ? EXT_IMAGEM : EXT_AUDIO;
      if (!permitidas.includes(ext)) return json(res, 400, { erro: `Tipo de arquivo não aceito: ${ext}` });
      const sub = subDoTipo(tipo);
      if (sub) await fsp.mkdir(path.join(pasta, sub), { recursive: true });
      const arqPedido = path.join(pasta, 'pedido.json');
      // nome combinado na criação do pedido = é ele mesmo (pode ser um reenvio). Fora da lista: nunca passa por cima de outro arquivo
      if (!JSON.parse(await fsp.readFile(arqPedido, 'utf8')).arquivos?.some((a) => a.tipo === tipo && a.salvo === nome))
        nome = nomeLivre(nome, (n) => fs.existsSync(path.join(pasta, sub, n)));
      await recebendo(pasta, () => receberArquivo(req, path.join(pasta, sub, nome)));
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      anotar(pedido, tipo, nome);
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }

    // webcam por cima: PUT /api/projetos/<id>/webcam?nome=x.mp4 (corpo = arquivo) → webcam-<nome> na pasta + pedido.webcam.arquivo.
    // Rota própria (não um "tipo" da /arquivo): um servidor antigo responderia "video" e juntaria a webcam no vídeo principal
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/webcam$/);
    if (m && req.method === 'PUT') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const nome0 = nomeSeguro(url.searchParams.get('nome'));
      if (!nome0) return json(res, 400, { erro: 'Nome de arquivo inválido.' });
      if (!EXT_VIDEO.includes(path.extname(nome0).toLowerCase())) return json(res, 400, { erro: `A webcam precisa ser um vídeo (${EXT_VIDEO.join(', ')}).` });
      const nome = nome0.startsWith('webcam') ? nome0 : 'webcam-' + nome0;
      await recebendo(pasta, () => receberArquivo(req, path.join(pasta, nome)));
      const arqPedido = path.join(pasta, 'pedido.json');
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      anotar(pedido, 'webcam', nome);
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }

    // fim do envio: marca o pedido como pronto para editar
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/concluir$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      const arqPedido = path.join(pasta, 'pedido.json');
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      const resta = faltam(pasta, pedido);
      if (resta.length) return json(res, 409, { erro: `Ainda falta enviar: ${resta.map((a) => a.nome).join(', ')}.`, faltam: resta });
      delete pedido.arquivos; // a lista só serve enquanto o envio não termina
      pedido.status = 'aguardando';
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true });
    }
    // miniatura do cartão (interface\miniaturas.mjs)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/miniatura$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]), pedido = lerJsonSeguro(path.join(pasta, 'pedido.json')), arquivos = await fsp.readdir(pasta).catch(() => []);
      const videos = arquivos.filter((a) => EXT_VIDEO.includes(path.extname(a).toLowerCase()) && a !== 'video_editado.mp4' && a !== pedido?.webcam?.arquivo);
      const arq = await miniatura(slug(m[1]), fonteDaMiniatura(pasta, { arquivos, videos, pecas: pecasDoProjeto(pasta, pedido), tipo: pedido?.tipo }));
      if (!arq) return json(res, 404, { erro: 'Sem miniatura.' });
      return enviarArquivo(req, res, arq);
    }
    // aviso do Windows quando uma tarefa termina: ligado/desligado
    if (rota === '/api/avisos' && req.method === 'GET') return json(res, 200, { ligado: avisosLigados() });
    if (rota === '/api/avisos' && req.method === 'POST') { ligarAvisos(JSON.parse(await lerCorpo(req)).ligado); return json(res, 200, { ligado: avisosLigados() }); }
    // GET /api/projetos/<id>/envio — o que falta de um envio que parou no meio ("Continuar envio")
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/envio$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      const pedido = lerJsonSeguro(path.join(pasta, 'pedido.json'));
      if (!pedido) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const resta = faltam(pasta, pedido);
      return json(res, 200, { status: pedido.status, formato: pedido.formato, conhecido: Array.isArray(pedido.arquivos), total: pedido.arquivos?.length || 0, faltam: resta, videos: pedido.videos || [] });
    }

    // ---------- API: biblioteca de estilos (menu "Estilos de vídeo") ----------
    if (rota === '/api/estilos/biblioteca' && req.method === 'GET') return json(res, 200, await listarBiblioteca());
    // POST /api/estilos/biblioteca/<estilo>/ajustar { ajuste, modo: mudar|copia, nome?, modelo? }
    //   mudar = o Claude muda o PRÓPRIO estilo (vale para todos os vídeos futuros com ele); estilo de fábrica ganha a pasta
    //           projetos\estilo-<id>\ na 1ª vez (pedido.embutido) · copia = estilo novo a partir dele, o original não muda
    let mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)\/ajustar$/);
    if (mb && req.method === 'POST') {
      const { ESTILOS } = await visuais();
      const estiloId = mb[1], x = ESTILOS[estiloId];
      if (!x) return json(res, 404, { erro: 'Não achei esse estilo. Feche a janela do imobOS Studio, espere uns 30 segundos e abra de novo.' });
      const d = JSON.parse((await lerCorpo(req, 50_000)) || '{}');
      const ajuste = String(d.ajuste || '').trim().slice(0, 2000);
      if (!ajuste) return json(res, 400, { erro: 'Escreva o que você quer mudar no estilo.' });
      const novaPasta = async (base, pedido, estilo) => {
        const id = idLivre(base, (x) => fs.existsSync(pastaDoEstilo(x)));
        await fsp.mkdir(path.join(pastaDoEstilo(id), 'trabalho'), { recursive: true });
        await fsp.writeFile(path.join(pastaDoEstilo(id), 'pedido.json'), JSON.stringify({ ...pedido, id, criadoEm: new Date().toISOString() }, null, 1), 'utf8');
        if (estilo) await fsp.writeFile(path.join(pastaDoEstilo(id), 'estilo.json'), JSON.stringify(estilo, null, 1), 'utf8');
        return id;
      };
      let pastaId, ajusteClaude = ajuste;
      if (d.modo === 'copia') {
        const titulo = String(d.nome || '').trim().slice(0, 60) || `${x.nome || estiloId} (variação)`;
        pastaId = await novaPasta(slug(titulo) || 'variacao', { tipo: 'estilo', titulo, baseDe: estiloId, observacoes: ajuste, videos: [], status: 'aguardando' });
        ajusteClaude = '';
      } else {
        pastaId = pastasPorEstilo().get(estiloId)?.pasta;
        if (!pastaId) pastaId = await novaPasta(estiloId, { tipo: 'estilo', titulo: x.nome || estiloId, embutido: true, estiloId, observacoes: '', videos: [], status: 'aguardando' },
          { id: estiloId, nome: x.nome || estiloId, descricao: x.desc || '' });
        anotarAjuste(pastaId, ajuste);
      }
      try { criadorEstilos.iniciar(pastaId, ajusteClaude, String(d.modelo || '')); }
      catch (e) { return json(res, 400, { erro: e.message.replace('Esse vídeo já está', 'Esse estilo já está') }); }
      return json(res, 200, { pasta: pastaId });
    }
    // POST /api/estilos/importar-pacote?trocar=1 (corpo = o .zip) — estilo pronto, com cenas, sons e guia (motor\estilos.mjs).
    // Já existe → 409 com existe: { nome, versao, antes } e a tela pergunta se é para trocar.
    if (rota === '/api/estilos/importar-pacote' && req.method === 'POST') {
      const trocar = url.searchParams.get('trocar') === '1';
      await fsp.mkdir(PASTA_ESTILOS, { recursive: true });
      const temp = path.join(PASTA_ESTILOS, `.recebendo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.zip`);
      let resp;
      try {
        await receberArquivo(req, temp, { limite: LIMITE_ZIP, msgLimite: 'Esse .zip é grande demais para um estilo (máximo 200 MB).' });
        if (trocar && trabalhoRodando()) throw new Error('Tem um vídeo sendo feito agora. Espere terminar para trocar o estilo.');
        const info = await instalarPacote(temp, { trocar, aoTrocar: (dir) => paraLixeira([dir]) });
        marcarExcluido(info.id, false);
        console.log(`[estilos] importado ${info.id} ${info.versao}`);
        resp = [200, info];
      } catch (e) { resp = [e.status || 400, { erro: e.message, ...(e.existe ? { existe: e.existe } : {}) }]; }
      await fsp.rm(temp, { force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
      return json(res, ...resp);
    }
    // POST /api/estilos/biblioteca/novo { nome, descricao, modelo } — estilo NOVO do zero, só pela descrição (sem vídeo de exemplo)
    if (rota === '/api/estilos/biblioteca/novo' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 50_000)) || '{}');
      const titulo = String(d.nome || '').trim().slice(0, 60), descricao = String(d.descricao || '').trim().slice(0, 4000);
      if (!slug(titulo)) return json(res, 400, { erro: 'Dê um nome para o estilo.' });
      if (descricao.length < 15) return json(res, 400, { erro: 'Descreva o estilo com um pouco mais de detalhe (cores, letras, ritmo, cenas…).' });
      const id = idLivre(slug(titulo), (x) => fs.existsSync(pastaDoEstilo(x)));
      await fsp.mkdir(path.join(pastaDoEstilo(id), 'trabalho'), { recursive: true });
      const pedido = { tipo: 'estilo', titulo, id, doPrompt: true, observacoes: descricao, videos: [], status: 'aguardando', criadoEm: new Date().toISOString() };
      await fsp.writeFile(path.join(pastaDoEstilo(id), 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      try { criadorEstilos.iniciar(id, '', String(d.modelo || '')); }
      catch (e) { return json(res, 400, { erro: e.message + ' (o pedido ficou salvo: dá para começar depois em Importar biblioteca)' }); }
      return json(res, 200, { pasta: id });
    }
    // DELETE /api/estilos/biblioteca/<estilo> — exclui o estilo (some das listas; as pastas estilo-* dele vão para a Lixeira).
    // DELETE /api/estilos/<pasta>/excluir — exclui uma importação (e o estilo que ela criou). Rotas próprias: servidor antigo responde 404.
    // POST /api/estilos/biblioteca/<estilo>/restaurar — traz de volta um estilo excluído (o código dele continua no motor).
    mb = rota.match(/^\/api\/estilos\/([a-z0-9-]+)\/excluir$/);
    if (mb && req.method === 'DELETE') {
      try { return json(res, 200, await excluirEstilo({ pastaId: mb[1] })); }
      catch (e) { return json(res, e.status || 400, { erro: e.message }); }
    }
    mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)$/);
    if (mb && req.method === 'DELETE') {
      try { return json(res, 200, await excluirEstilo({ estiloId: mb[1] })); }
      catch (e) { return json(res, e.status || 400, { erro: e.message }); }
    }
    mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)\/restaurar$/);
    if (mb && req.method === 'POST') { marcarExcluido(mb[1], false); return json(res, 200, { ok: true }); }
    mb = rota.match(/^\/estilos-exemplo\/([a-z0-9-]+)\.mp4$/);
    if (mb && req.method === 'GET') {
      const ex = exemploDoEstilo(mb[1], pastasPorEstilo().get(mb[1])?.pasta);
      if (!ex) return json(res, 404, { erro: 'Esse estilo ainda não tem vídeo de exemplo.' });
      return enviarArquivo(req, res, ex.arq, url.searchParams.has('baixar') ? `estilo-${mb[1]}.mp4` : null);
    }

    // ---------- API: importar biblioteca (vídeos de exemplo → estilo de edição novo) ----------
    if (rota === '/api/estilos' && req.method === 'GET') return json(res, 200, await listarImportacoes());
    if (rota === '/api/estilos' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      const titulo = String(d.titulo || '').trim();
      const base = slug(titulo);
      if (!base) return json(res, 400, { erro: 'Dê um nome para o estilo.' });
      const id = idLivre(base, (x) => fs.existsSync(pastaDoEstilo(x)));
      const pasta = pastaDoEstilo(id);
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const pedido = { tipo: 'estilo', titulo, id, observacoes: String(d.observacoes || '').slice(0, 4000), videos: [], status: 'enviando', criadoEm: new Date().toISOString() };
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 201, { id, pasta: `projetos\\estilo-${id}` });
    }
    // POST /api/estilos/de-link { link, titulo, canal, ate?, observacoes?, modelo? } — "🧬 Clonar estilo" da área YouTube:
    // baixa o vídeo (motor\ytdlp.mjs; vídeo longo = só o começo, `ate` em s) para projetos\estilo-<id>\referencia.mp4 e já
    // manda o Claude criar o estilo (mesmo fluxo do Importar biblioteca). Só a gramática de edição: nada de logo/rosto/voz/música.
    if (rota === '/api/estilos/de-link' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
      const link = String(d.link || '').trim();
      if (!/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(link)) return json(res, 400, { erro: 'Link do YouTube inválido.' });
      const original = String(d.titulo || '').trim().slice(0, 120) || 'vídeo do YouTube';
      const titulo = `Estilo de "${original.slice(0, 50)}"`;
      const base = slug('clone ' + original).slice(0, 40).replace(/-+$/, '') || 'clone';
      const id = idLivre(base, (x) => fs.existsSync(pastaDoEstilo(x)));
      const pasta = pastaDoEstilo(id), arqPedido = path.join(pasta, 'pedido.json');
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const ate = Number(d.ate) > 0 ? Math.min(600, Number(d.ate)) : null;
      const observacoes = [
        `Clonado da área YouTube: "${original}"${d.canal ? ` (canal ${String(d.canal).slice(0, 80)})` : ''} — ${link}${ate ? ` (só os primeiros ${ate} s)` : ''}.`,
        'Vídeo de TERCEIROS: aprenda só a gramática de edição (ritmo dos cortes, enquadramento, legenda, textos na tela, zoom, transições, sons).',
        'Não copie logo, marca, rosto, personagem, voz, música nem texto do vídeo.',
        String(d.observacoes || '').trim(),
      ].filter(Boolean).join('\n');
      const pedido = { tipo: 'estilo', titulo, id, observacoes, videos: [], status: 'baixando', origem: { link, titulo: original, canal: d.canal || null, ate }, criadoEm: new Date().toISOString() };
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      const job = { status: 'baixando', pct: 0, ctrl: new AbortController() };
      baixandoEstilo.set(id, job);
      baixarLink({ pasta, link, de: ate ? 0 : null, ate, sinal: job.ctrl.signal, aoProgresso: (p) => Object.assign(job, { pct: p.pct ?? job.pct }) })
        .then(async () => {
          await fsp.rename(path.join(pasta, 'original.mp4'), path.join(pasta, 'referencia.mp4'));
          Object.assign(pedido, { videos: ['referencia.mp4'], status: 'aguardando' });
          await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
          baixandoEstilo.delete(id);
          try { criadorEstilos.iniciar(id, '', String(d.modelo || '')); } catch (e) { console.log(`[clonar estilo] ${id}: ${e.message}`); }
        })
        .catch(async (e) => {
          Object.assign(job, { status: 'erro', erro: e.message });
          pedido.status = 'erro-download'; await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8').catch(() => {});
        });
      return json(res, 201, { id, pasta: `projetos\\estilo-${id}` });
    }
    let me = rota.match(/^\/api\/estilos\/([a-z0-9-]+)\/(arquivo|concluir|criar|edicao|cancelar|abrir)$/);
    if (me) {
      const id = slug(me[1]), pasta = pastaDoEstilo(id), acao = me[2];
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Importação não encontrada.' });
      const arqPedido = path.join(pasta, 'pedido.json');
      if (acao === 'arquivo' && req.method === 'PUT') {
        const nome = nomeSeguro(url.searchParams.get('nome'));
        if (!nome || !EXT_VIDEO.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um vídeo (MP4, MOV, MKV, WEBM, AVI).' });
        if (/^exemplo\./i.test(nome)) return json(res, 400, { erro: 'Renomeie o arquivo (exemplo.mp4 é o nome do resultado).' });
        const destino = path.join(pasta, nome);
        await receberArquivo(req, destino);
        const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
        if (!pedido.videos.includes(nome)) pedido.videos.push(nome);
        await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
        return json(res, 200, { ok: true, nome });
      }
      if (acao === 'concluir' && req.method === 'POST') {
        const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
        pedido.status = 'aguardando';
        await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
        return json(res, 200, { ok: true });
      }
      if (acao === 'criar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req)) || '{}');
        // retomar: true = continuar uma criação/ajuste que parou no meio (limite de uso da conta, programa fechado)
        try { const r = criadorEstilos.iniciar(id, d.ajuste, String(d.modelo || ''), '', { retomar: d.retomar === true }); if (String(d.ajuste || '').trim() && d.retomar !== true) anotarAjuste(id, String(d.ajuste).trim()); return json(res, 200, r); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      if (acao === 'edicao' && req.method === 'GET') return json(res, 200, criadorEstilos.estado(id) || { status: null, etapas: [] });
      if (acao === 'cancelar' && req.method === 'POST') return json(res, 200, { ok: criadorEstilos.cancelar(id) });
      if (acao === 'abrir' && req.method === 'POST') { exec(`explorer "${pasta}"`, { windowsHide: true }); return json(res, 200, { ok: true }); }
    }
    me = rota.match(/^\/estilos-importados\/([a-z0-9-]+)\/exemplo\.mp4$/);
    if (me && req.method === 'GET') return enviarArquivo(req, res, path.join(pastaDoEstilo(me[1]), 'exemplo.mp4'), url.searchParams.has('baixar') ? `estilo-${me[1]}.mp4` : null);

    // ---------- "Editar agora": o Claude Code edita o vídeo ----------
    // GET /api/claude — a IA escolhida (Gemini, OpenAI, Anthropic), as configuradas e todos os modelos dela
    if (rota === '/api/claude' && req.method === 'GET') {
      const atualIa = escolhaClaude().ia;
      if (MODO_SERVIDOR && temChaveProvedor(atualIa) && !temCatalogoProvedor(atualIa)) {
        try { await atualizarCatalogoProvedor(atualIa); } catch {}
      }
      return json(res, 200, infoIA(), { 'Cache-Control': 'no-store' });
    }
    // GET /api/ia/uso — mostrador: quanto sobra da conta da IA escolhida (se ela informa)
    if (rota === '/api/ia/uso' && req.method === 'GET') return json(res, 200, await usoIA());
    // POST /api/claude/escolha { ia?, modelo?, esforco? } — IA, modelo e esforço que valem para TUDO que o app pede à IA
    if (rota === '/api/claude/escolha' && req.method === 'POST') {
      let d = {}; try { d = JSON.parse((await lerCorpo(req, 10_000)) || '{}'); } catch {}
      const nova = salvarEscolhaClaude(d);
      if (MODO_SERVIDOR && temChaveProvedor(nova.ia) && !temCatalogoProvedor(nova.ia)) {
        try { await atualizarCatalogoProvedor(nova.ia); } catch {}
      }
      return json(res, 200, infoIA(), { 'Cache-Control': 'no-store' });
    }
    if (await aoVivo.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await revisao.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await animados.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (await rotasMarcas(req, res, rota, url, { json, lerCorpo })) return;
    if (await editorTela.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await editorCenas.rotas(req, res, rota, url, { json, lerCorpo, slug })) return;
    if (await midia.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await fabrica.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (rota === '/api/calendario-unificado' && req.method === 'GET') {
      return json(res, 200, montarCalendarioUnificado(url.searchParams.get('dias') || 7), { 'Cache-Control': 'no-store' });
    }
    if (instagram && await instagram.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (radar && await radar.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (gdrive && await gdrive.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (await imagemIA.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await recorte.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await gerarVoz.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await cenasUsuario.rotas(req, res, rota, { json, lerCorpo })) return;

    // POST /api/projetos/<id>/editar { ajuste?, modelo? }  (sem ajuste = edição completa a partir do pedido;
    // modelo = fable|opus|sonnet|haiku, vazio = padrão da conta — lista em interface\edicao-claude.mjs)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/editar$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const d = JSON.parse((await lerCorpo(req)) || '{}');
      const live = aoVivo.estado(slug(m[1]));
      if (live && !d.ajuste) { // "Editar agora" de uma live = cortes do trecho que ainda não virou corte
        try { return json(res, 200, await aoVivo.rodadaDeCortes(slug(m[1]), { modelo: String(d.modelo || ''), forcar: true })); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      // ajuste/mais cortes numa live ainda gravando: o ao-vivo.mp4 precisa ter o que já foi gravado
      if (live && ['gravando', 'parado'].includes(live.status)) {
        try { await new Promise((ok, falha) => { const p = spawn(process.execPath, [path.join(RAIZ, 'motor', 'aovivo.mjs'), '--pasta', pasta, '--juntar'], { windowsHide: true }); p.on('close', (c) => (c === 0 ? ok() : falha(new Error('Não consegui juntar a gravação da live.')))); }); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      try { return json(res, 200, editor.iniciar(slug(m[1]), d.ajuste, String(d.modelo || ''), '', { guardarNoPerfil: d.guardarNoPerfil === true, retomar: d.retomar === true })); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    // GET /api/projetos/<id>/previsto?ajuste=1 — quanto uma edição do Claude costuma levar (mediana das últimas do mesmo tipo)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/previsto$/);
    if (m && req.method === 'GET') return json(res, 200, editor.previsto(slug(m[1]), url.searchParams.get('ajuste') === '1'));
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/edicao$/);
    if (m && req.method === 'GET') return json(res, 200, editor.estado(slug(m[1])) || { status: null, etapas: [] });
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/cancelar$/);
    if (m && req.method === 'POST') return json(res, 200, { ok: editor.cancelar(slug(m[1])) });

    // abre a pasta do projeto no Explorer
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/abrir$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      exec(`explorer "${pasta}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }

    // DELETE /api/projetos/<id> — exclui o vídeo (a pasta inteira vai para a Lixeira do Windows)
    // DELETE /api/projetos/<id>/cortes — projeto de cortes: apaga SÓ os cortes e mantém o vídeo longo e a fala reconhecida.
    // Rota própria (não um parâmetro): uma tela nova falando com um servidor antigo recebe "rota não encontrada" em vez de apagar tudo.
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)(\/cortes)?$/);
    if (m && req.method === 'DELETE') {
      const id = slug(m[1]), pasta = pastaDoProjeto(id);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Esse vídeo não existe mais.' });
      const motivo = projetoOcupado(id, pasta);
      if (motivo) return json(res, 409, { erro: `Não dá para excluir agora: ${motivo}. Espere terminar (ou cancele) e tente de novo.` });
      try { return json(res, 200, m[2] ? await excluirCortes(id, pasta) : await excluirProjeto(id, pasta)); }
      catch (e) { return json(res, 409, { erro: e.message }); }
    }

    // ---------- vídeos JÁ BAIXADOS por link (Cortes): reaproveitar sem baixar de novo ----------
    // projetos video-* com "link" no pedido e original.mp4 completo (download que terminou)
    if (rota === '/api/baixados' && req.method === 'GET') {
      const lista = [];
      await Promise.all((await fsp.readdir(PROJETOS, { withFileTypes: true }).catch(() => [])).map(async (d) => {
        if (!d.isDirectory() || !d.name.startsWith('video-')) return;
        const pasta = path.join(PROJETOS, d.name), id = d.name.slice(6);
        let p; try { p = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch { return; }
        if (!p.link) return;
        const dl = downloads.get(id);
        if (dl?.status === 'baixando') return;
        const arq = path.join(pasta, 'original.mp4');
        let st; try { st = await fsp.stat(arq); } catch { return; }
        const duracao = await duracaoDe(arq);
        if (!duracao) return; // arquivo incompleto
        let transcrito = false; try { transcrito = fs.existsSync(path.join(pasta, 'palavras.json')); } catch {}
        lista.push({
          id, titulo: p.titulo, link: p.link, origem: p.origem || null, trecho: p.trecho || null,
          duracao, tamanho: st.size, em: st.mtime.toISOString(),
          temCortes: fs.existsSync(path.join(pasta, 'cortes', 'cortes.json')), transcrito, status: p.status || null,
          layout: p.layout || null, // a webcam marcada da última vez volta sozinha
        });
      }));
      return json(res, 200, lista.sort((a, b) => b.em.localeCompare(a.em)));
    }

    // ---------- vídeo por LINK (Cortes): informações e download com progresso (motor\ytdlp.mjs) ----------
    if (rota === '/api/link/info' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      if (!/^https?:\/\//i.test(String(d.link || '').trim())) return json(res, 400, { erro: 'Cole o link completo do vídeo (começa com https://).' });
      try {
        const i = await infoDoLink(String(d.link).trim());
        // live no ar: a tela oferece "Acompanhar a live" (grava a partir de agora e faz cortes durante) em vez de baixar
        return json(res, 200, i);
      } catch (e) { return json(res, 400, { erro: e.message }); }
    }
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/baixar$/);
    if (m) {
      const id = slug(m[1]), pasta = pastaDoProjeto(id);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const job = downloads.get(id);
      if (req.method === 'GET') return json(res, 200, job ? { status: job.status, pct: job.pct, fase: job.fase, velocidade: job.velocidade, eta: job.eta, erro: job.erro } : { status: null });
      if (req.method === 'DELETE') { job?.ctrl.abort(); return json(res, 200, { ok: !!job }); }
      if (req.method === 'POST') {
        if (job?.status === 'baixando') return json(res, 409, { erro: 'Esse vídeo já está sendo baixado.' });
        const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
        let de, ate;
        try { de = segundos(d.de); ate = segundos(d.ate); } catch (e) { return json(res, 400, { erro: e.message }); }
        if (de !== null && ate !== null && ate <= de) return json(res, 400, { erro: 'O fim do trecho tem que ser depois do começo.' });
        const novo = { status: 'baixando', pct: 0, fase: 'iniciando', ctrl: new AbortController() };
        downloads.set(id, novo);
        baixarLink({ pasta, link: String(d.link || '').trim(), de, ate, sinal: novo.ctrl.signal, aoProgresso: (p) => Object.assign(novo, p) })
          .then(async () => {
            const arq = path.join(pasta, 'pedido.json');
            const pedido = JSON.parse(await fsp.readFile(arq, 'utf8'));
            Object.assign(pedido, { videos: ['original.mp4'], link: String(d.link).trim(), origem: d.origem || null, trecho: de !== null || ate !== null ? { de, ate } : null });
            await fsp.writeFile(arq, JSON.stringify(pedido, null, 1), 'utf8');
            Object.assign(novo, { status: 'pronto', pct: 100 });
          })
          .catch((e) => Object.assign(novo, { status: 'erro', erro: e.message }));
        return json(res, 200, { ok: true });
      }
    }

    // roteiro de um projeto (teleprompter do "Gravar narração")
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/roteiro$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      let roteiro = '';
      try { roteiro = await fsp.readFile(path.join(pasta, 'roteiro.txt'), 'utf8'); } catch {}
      return json(res, 200, { roteiro });
    }
    // arquivo de mídia de dentro de um projeto (vídeos originais para a thumbnail, cortes, slides, textos):
    // GET /projetos/<id>/arq/<caminho>   (?baixar = baixar). A pasta trabalho\ fica de fora.
    m = rota.match(/^\/projetos\/([a-z0-9-]+)\/arq\/(.+)$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      const arq = pasta && path.resolve(pasta, decodeURIComponent(m[2]));
      const permitidas = [...EXT_VIDEO, ...EXT_IMAGEM, '.srt', '.txt'];
      const dentro = arq && arq.startsWith(pasta + path.sep) && !path.relative(pasta, arq).split(path.sep).includes('trabalho');
      if (!dentro || !permitidas.includes(path.extname(arq).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, arq, url.searchParams.has('baixar') ? `${m[1]}-${path.basename(arq)}` : null);
    }
    // salvar thumbnail/capa do editor de thumbnail: PUT /api/thumbs?projeto=<id>&nome=<nome>&formato=16x9|9x16 (corpo = PNG)
    // com projeto → projetos\video-<id>\thumb.jpg (16:9) ou capa.jpg (9:16); sem → projetos\thumbs\<nome>.jpg. JPG ≤ 2 MB (limite do YouTube).
    if (rota === '/api/thumbs' && req.method === 'PUT') {
      const projeto = url.searchParams.get('projeto');
      const vertical = url.searchParams.get('formato') === '9x16';
      let destino;
      if (projeto) {
        const pasta = pastaDoProjeto(projeto);
        if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
        destino = path.join(pasta, vertical ? 'capa.jpg' : 'thumb.jpg');
      } else {
        const nome = slug(url.searchParams.get('nome')) || 'thumbnail';
        await fsp.mkdir(path.join(PROJETOS, 'thumbs'), { recursive: true });
        let n = 1; destino = path.join(PROJETOS, 'thumbs', nome + (vertical ? '-capa' : '') + '.jpg');
        while (fs.existsSync(destino)) destino = path.join(PROJETOS, 'thumbs', `${nome}${vertical ? '-capa' : ''}-${++n}.jpg`);
      }
      const png = Buffer.from(await lerCorpo(req, 40_000_000, true));
      if (png.subarray(1, 4).toString() !== 'PNG') return json(res, 400, { erro: 'Imagem inválida.' });
      const temp = destino + '.png';
      await fsp.writeFile(temp, png);
      let ok = false;
      for (const q of [2, 3, 5, 8, 12]) {
        const r = spawnSync(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', temp, '-q:v', String(q), destino], { windowsHide: true });
        if (r.status === 0 && fs.statSync(destino).size <= 2 * 1024 * 1024) { ok = true; break; }
      }
      await fsp.rm(temp, { force: true });
      if (!ok) return json(res, 500, { erro: 'Não consegui salvar a imagem em JPG.' });
      return json(res, 200, { ok: true, arquivo: path.relative(PROJETOS, destino), caminho: destino, tamanho: fs.statSync(destino).size, url: '/thumbs-salvas/' + encodeURIComponent(path.relative(PROJETOS, destino).split(path.sep).join('/')) });
    }
    // ver/abrir uma thumbnail salva
    m = rota.match(/^\/thumbs-salvas\/(.+)$/);
    if (m && req.method === 'GET') {
      const alvo = path.resolve(PROJETOS, decodeURIComponent(m[1]));
      if (!alvo.startsWith(PROJETOS + path.sep) || path.extname(alvo).toLowerCase() !== '.jpg') { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, alvo, url.searchParams.has('baixar') ? path.basename(alvo) : null);
    }
    if (rota === '/api/thumbs/abrir' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req)) || '{}');
      const alvo = path.resolve(PROJETOS, String(d.arquivo || ''));
      if (!alvo.startsWith(PROJETOS + path.sep) || !fs.existsSync(alvo)) return json(res, 404, { erro: 'Arquivo não encontrado.' });
      exec(`explorer /select,"${alvo}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }

    // download de todos os slides de um carrossel em .zip (PKZIP STORE, zero dependências)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/carrossel\.zip$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const arqJson = path.join(pasta, 'carrossel', 'carrossel.json');
      if (!fs.existsSync(arqJson)) return json(res, 404, { erro: 'Carrossel ainda não foi gerado.' });
      let meta; try { meta = JSON.parse(fs.readFileSync(arqJson, 'utf8')); } catch { return json(res, 500, { erro: 'Metadados do carrossel inválidos.' }); }
      const entries = [];
      for (const rel of (Array.isArray(meta.slides) ? meta.slides : [])) {
        const alvo = path.resolve(pasta, String(rel));
        if (alvo.startsWith(pasta + path.sep) && fs.existsSync(alvo)) {
          entries.push({ nome: path.basename(alvo), dados: fs.readFileSync(alvo) });
        }
      }
      const legenda = path.join(pasta, 'carrossel', 'legenda-post.txt');
      if (fs.existsSync(legenda)) entries.push({ nome: 'legenda-post.txt', dados: fs.readFileSync(legenda) });
      if (!entries.length) return json(res, 404, { erro: 'Nenhum slide encontrado.' });
      const zipBuf = criarZipBuffer(entries);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${m[1]}-carrossel.zip`)}`,
        'Content-Length': zipBuf.length,
        'Cache-Control': 'no-store',
      });
      return res.end(zipBuf);
    }

    // vídeo editado (para assistir na interface)
    // vídeo editado e legenda.srt (?baixar = baixar com o nome do vídeo)
    m = rota.match(/^\/projetos\/([a-z0-9-]+)\/(video_editado\.mp4|legenda\.srt)$/);
    if (m && req.method === 'GET') {
      const arq = path.join(pastaDoProjeto(m[1]), m[2]);
      return enviarArquivo(req, res, arq, url.searchParams.has('baixar') ? `${m[1]}${path.extname(m[2])}` : null);
    }

    // ---------- arquivos da interface ----------
    // logo da raiz em qualquer formato (logo.png, logo.jpg, logo.jpeg ou logo.webp)
    if (rota === '/logo' || rota === '/logo.png') {
      // procura em interface\ (onde fica desde 11/11/2026) e, se não achar, na pasta principal
      const achada = [AQUI, RAIZ].flatMap((p) => ['logo.png', 'logo.jpg', 'logo.jpeg', 'logo.webp'].map((n) => path.join(p, n))).find((f) => fs.existsSync(f));
      return enviarArquivo(req, res, achada || path.join(RAIZ, 'logo.png'));
    }
    if (rota === '/fonte.ttf') {
      const ariblk = path.join(RAIZ, 'fontes', 'ariblk.ttf');
      const fallback = path.join(RAIZ, 'fontes', 'montserrat-900.ttf');
      return enviarArquivo(req, res, fs.existsSync(ariblk) ? ariblk : fallback);
    }
    const relPub = rota === '/' ? 'index.html' : path.normalize(rota).replace(/^([/\\])+/, '');
    let arq = path.join(AQUI, 'publico', relPub);
    if (!arq.startsWith(path.join(AQUI, 'publico'))) { res.writeHead(403); return res.end(); }
    // miniaturas, prévias e amostras do Kit Premium (premium\\publico): estilos, transições, músicas e efeitos
    if (!fs.existsSync(arq) && temPremium()) { const k = path.join(PASTA_PREMIUM, 'publico', relPub); if (k.startsWith(path.join(PASTA_PREMIUM, 'publico') + path.sep) && fs.existsSync(k)) arq = k; }
    // capa e prévias de um estilo importado (.zip): estilos\<id>\previas
    const mp = !fs.existsSync(arq) && rota.match(/^\/estilos\/(?:previas\/)?([a-z0-9-]+?)(?:-(vertical|horizontal)\.mp4|\.jpg)$/), pac = mp && pacoteDoEstilo(mp[1]);
    if (pac?.pastaPrevias) arq = path.join(pac.pastaPrevias, mp[2] ? `${mp[2]}.mp4` : 'capa.jpg');
    return enviarArquivo(req, res, arq);
  } catch (e) {
    console.error(e);
    json(res, 500, { erro: e.message });
  }
});

// o .pipe() não fecha o arquivo quando o player desiste no meio (pular no vídeo, fechar a janela): o arquivo ficava aberto
// e o Windows não deixava trocá-lo (ex.: o editor da tela refazendo o vídeo-fonte). Aqui ele fecha junto com a resposta.
function enviarStream(st, res) {
  st.pipe(res);
  res.on('close', () => st.destroy());
  st.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
}
// envia arquivo com suporte a Range (para o player de vídeo poder avançar)
async function enviarArquivo(req, res, arq, baixarComo = null) {
  let st;
  try { st = await fsp.stat(arq); if (!st.isFile()) throw 0; } catch { res.writeHead(404); return res.end('não encontrado'); }
  const tipo = TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream';
  if (baixarComo) res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(baixarComo)}`);
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range && (range[1] || range[2])) {
    // "bytes=-500" = os ÚLTIMOS 500; o fim nunca passa do tamanho do arquivo
    const ini = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
    const fim = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
    if (ini >= st.size || ini > fim) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fim}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fim - ini + 1 });
    return enviarStream(fs.createReadStream(arq, { start: ini, end: fim }), res);
  }
  res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  enviarStream(fs.createReadStream(arq), res);
}

servidor.requestTimeout = 0; // vídeos grandes podem demorar para enviar
// abre a janela do programa (ou a aba, com --navegador)
function abrirInterface() {
  if (MODO_SERVIDOR || ARGS.includes('--sem-navegador') || process.env.VOLKTRA_SEM_NAVEGADOR === '1') return;
  const end = `http://localhost:${PORTA}`;
  if (ARGS.includes('--navegador')) return abrirNoNavegadorPadrao(end);
  abrirJanela(`${end}/?janela=1`, { log: console.log });
}
// A última instalação terminou com erro e o instalador mudou depois disso (chegou numa atualização)? Roda ele de novo por trás,
// escondido: conserta sozinho o que a versão nova corrige (ex.: modelo do Whisper estragado) sem o cliente rodar o .bat.
// Roda 1 vez por atualização: ele regrava o instalacao.json, que fica mais novo que o instalar.mjs.
function reconferirInstalacao() {
  try {
    const arqInst = path.join(RAIZ, 'motor', 'instalacao.json'), script = path.join(RAIZ, 'motor', 'instalar.mjs');
    if (!fs.existsSync(arqInst) || !fs.existsSync(script)) return;
    const inst = JSON.parse(fs.readFileSync(arqInst, 'utf8'));
    if (!inst?.erros?.length || fs.statSync(script).mtimeMs <= fs.statSync(arqInst).mtimeMs) return;
    console.log('  A última instalação teve erro: conferindo de novo por trás com a versão nova...');
    const p = spawn(process.execPath, [script], { cwd: RAIZ, windowsHide: true, stdio: 'ignore' });
    p.on('close', (c) => console.log(c === 0 ? '  Instalação conferida: tudo certo.' : '  A conferência da instalação ainda achou problema (motor\\instalacao.json).'));
    p.on('error', () => {});
  } catch {}
}

// Um erro solto (ex.: o antivírus segurando um arquivo) fechava o programa inteiro, com tudo que estava rodando. Com ele já aberto, só anota.
for (const ev of ['unhandledRejection', 'uncaughtException']) process.on(ev, (e) => {
  console.error('Erro inesperado (o programa continua aberto):', e);
  if (!servidor.listening) process.exit(1); // nem chegou a abrir: não tem o que manter
});
servidor.listen(PORTA, HOST_BIND, () => {
  try { const n = sincronizarFontes(); if (n) console.log(`  Kit Premium: ${n} fontes copiadas para a biblioteca.`); } catch {}
  if (!MODO_SERVIDOR) reconferirInstalacao();
  voltarPendentes(PROJETOS, (t) => console.log('  ' + t)); // editor da tela que parou no meio (programa fechado): volta ao que era
  const label = PUBLIC_ORIGIN || `http://${HOST_BIND}:${PORTA}`;
  console.log(`\n  imobOS Studio rodando em ${label} (modo ${MODO_SERVIDOR ? 'servidor' : 'local'})\n`);
  if (radar) radar.iniciarTimer();
  abrirInterface();
});
servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    // já estava aberto: só abre outra janela para ele
    console.log(`O VolktraEditor já está rodando em http://localhost:${PORTA}: abrindo a janela.`);
    abrirInterface();
    if (MODO_JANELA) setTimeout(() => process.exit(0), 1500);
  } else console.error(e);
});
