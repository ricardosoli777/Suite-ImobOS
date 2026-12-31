// =====================================================================================
// imobOS Studio — Anexos por Criativo (Books PDF, Imagens e Documentos + Google Drive)
// Aceita upload direto de books de imóveis (PDF/DOCX), textos (TXT/MD/CSV/JSON) e
// imagens (JPG/PNG/WEBP), extrai texto descritivo e páginas/fotos otimizadas com sharp,
// e sincroniza os originais na pasta dedicada do criativo no Google Drive.
// =====================================================================================
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PASTA_APP } from './janela.mjs';

const execFileAsync = promisify(execFile);

const LOTE_RE = /^[a-z0-9-]{4,64}$/;
const EXT_IMAGEM = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const EXT_TEXTO = new Set(['.txt', '.md', '.csv', '.json']);
const EXT_DOC = new Set(['.pdf', '.docx', '.txt', '.md', '.csv', '.json']);
const MAX_IMG_BYTES = 25 * 1024 * 1024;
const MAX_DOC_BYTES = 50 * 1024 * 1024;
const MAX_ARQUIVOS_LOTE = 20;
const MAX_IMAGENS_EXT = 16;
const MAX_TEXTO_POR_ARQ = 30_000;
const MAX_TEXTO_PROMPT = 12_000;
const PRUNE_MAX_IDADE_MS = 72 * 60 * 60 * 1000;
const PRUNE_INTERVALO_MS = 6 * 60 * 60 * 1000;

const MIME_POR_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

let sharpModCache = undefined;
async function carregarSharp() {
  if (sharpModCache !== undefined) return sharpModCache;
  try {
    const mod = await import('sharp');
    sharpModCache = mod.default || mod;
  } catch {
    sharpModCache = null;
  }
  return sharpModCache;
}

function lerJsonSeguro(arq, padrao) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return padrao; }
}

function gravarJsonAtomico(arq, valor) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(valor, null, 2), 'utf8');
  fs.renameSync(tmp, arq);
}

function decodificarEntidadesXml(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

function limparTextoExtraido(txt, limite = MAX_TEXTO_POR_ARQ) {
  return String(txt || '')
    .replace(/\r\n/g, '\n')
    .replace(/\f/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, limite);
}

export function limparNomeCriativoDeArquivo(nomeArquivo) {
  const base = path.basename(String(nomeArquivo || '')).replace(/\.[^.]+$/, '');
  const limpo = base
    .replace(/[_-]+/g, ' ')
    .replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return limpo || 'Criativo';
}

function sanitizarNomeArquivo(nome) {
  const base = path.basename(String(nome || '').replace(/\\/g, '/'));
  const ext = path.extname(base).toLowerCase();
  const semExt = base.slice(0, base.length - ext.length)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'arquivo';
  return `${semExt}${ext}`;
}

function gerarIdCurto(prefixo) {
  return `${prefixo}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
}

function nomeLivreNaPasta(pasta, nome) {
  const ext = path.extname(nome);
  const base = nome.slice(0, nome.length - ext.length);
  let cand = nome;
  let n = 1;
  while (fs.existsSync(path.join(pasta, cand))) {
    cand = `${base}-${n++}${ext}`;
  }
  return cand;
}

/**
 * Extrai texto (word/document.xml) e imagens embutidas (word/media/*) de um buffer DOCX (ZIP)
 * usando apenas módulos nativos do Node.js (zlib + DataView/Buffer).
 */
export function extrairZipDocx(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw new Error('Arquivo DOCX inválido ou corrompido.');
  }
  // Localiza End Of Central Directory (assinatura 0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65_557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Estrutura ZIP do DOCX não encontrada.');
  }
  const totalEntradas = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  let texto = '';
  const imagens = [];

  for (let idx = 0; idx < totalEntradas && pos + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    const ehDocXml = name === 'word/document.xml';
    const ehMedia = /^word\/media\/[^/]+\.(jpe?g|png|webp)$/i.test(name);
    if (!ehDocXml && !(ehMedia && imagens.length < MAX_IMAGENS_EXT)) continue;
    if (localHeaderOffset + 30 > buf.length) continue;
    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) continue;

    const rawEntry = buf.subarray(dataStart, dataEnd);
    let conteudo;
    try {
      if (metodo === 0) conteudo = Buffer.from(rawEntry);
      else if (metodo === 8) conteudo = zlib.inflateRawSync(rawEntry, { maxOutputLength: 20 * 1024 * 1024 });
      else continue;
    } catch {
      continue;
    }

    if (ehDocXml) {
      const xml = conteudo.toString('utf8');
      const limpo = xml
        .replace(/<\/w:p>/gi, '\n')
        .replace(/<w:br[^>]*\/>/gi, '\n')
        .replace(/<w:tab[^>]*\/>/gi, ' ')
        .replace(/<[^>]+>/g, '');
      texto = limparTextoExtraido(decodificarEntidadesXml(limpo));
    } else if (ehMedia) {
      imagens.push({
        nomeOriginal: path.basename(name),
        ext: path.extname(name).toLowerCase(),
        buffer: conteudo,
      });
    }
  }

  return { texto, imagens };
}

async function otimizarImagemArquivo(arqPath) {
  const sharp = await carregarSharp();
  if (!sharp) return;
  const ext = path.extname(arqPath).toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return;
  const tmp = `${arqPath}.opt.tmp`;
  try {
    let pipe = sharp(arqPath)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
    if (ext === '.jpg' || ext === '.jpeg') pipe = pipe.jpeg({ quality: 84, mozjpeg: true });
    else if (ext === '.png') pipe = pipe.png({ compressionLevel: 8 });
    else if (ext === '.webp') pipe = pipe.webp({ quality: 84 });
    await pipe.toFile(tmp);
    await fsp.rename(tmp, arqPath);
  } catch {
    try { await fsp.unlink(tmp); } catch {}
  }
}

async function extrairPdf(pdfPath, pastaImagens, prefixoId) {
  let texto = '';
  let paginas = 0;
  let aviso = '';
  const imagens = [];

  try {
    const { stdout } = await execFileAsync('pdftotext', ['-layout', '-enc', 'UTF-8', pdfPath, '-'], {
      timeout: 25_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    texto = limparTextoExtraido(stdout);
  } catch (e) {
    if (e?.code === 'ENOENT') {
      return {
        texto: '',
        paginas: 0,
        imagens: [],
        aviso: 'Poppler indisponível neste ambiente; arquivo PDF salvo sem extração automática.',
      };
    }
    aviso = `Aviso ao extrair texto do PDF: ${String(e?.message || '').slice(0, 120)}`;
  }

  try {
    const prefixoSaida = path.join(pastaImagens, `${prefixoId}-pag`);
    await execFileAsync('pdftoppm', ['-jpeg', '-r', '140', '-f', '1', '-l', String(MAX_IMAGENS_EXT), pdfPath, prefixoSaida], {
      timeout: 45_000,
    });
    const gerados = (await fsp.readdir(pastaImagens))
      .filter((f) => f.startsWith(`${prefixoId}-pag-`) && f.toLowerCase().endsWith('.jpg'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    paginas = gerados.length;
    for (let i = 0; i < gerados.length; i++) {
      const nomeArq = gerados[i];
      await otimizarImagemArquivo(path.join(pastaImagens, nomeArq));
      imagens.push({
        id: gerarIdCurto('img'),
        nome: nomeArq,
        nomeOriginal: `pagina-${i + 1}.jpg`,
        pagina: i + 1,
      });
    }
  } catch (e) {
    if (e?.code === 'ENOENT') {
      aviso = aviso || 'Poppler indisponível neste ambiente; arquivo PDF salvo sem extração automática.';
    } else {
      aviso = aviso || `Aviso ao renderizar páginas do PDF: ${String(e?.message || '').slice(0, 120)}`;
    }
  }

  return { texto, paginas, imagens, aviso };
}

async function receberStreamArquivo(req, destino, limiteBytes) {
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  const tmp = `${destino}.${process.pid}.${Date.now()}.tmp`;
  let total = 0;
  const ws = fs.createWriteStream(tmp);
  try {
    for await (const chunk of req) {
      total += chunk.length;
      if (total > limiteBytes) {
        const err = new Error(`Arquivo acima do limite permitido (${Math.round(limiteBytes / 1048576)} MB).`);
        err.statusCode = 413;
        throw err;
      }
      if (!ws.write(chunk)) {
        await new Promise((resolve) => ws.once('drain', resolve));
      }
    }
    await new Promise((resolve, reject) => {
      ws.end((err) => (err ? reject(err) : resolve()));
    });
    if (total === 0) {
      const err = new Error('O arquivo enviado está vazio.');
      err.statusCode = 400;
      throw err;
    }
    await fsp.rename(tmp, destino);
    return total;
  } catch (e) {
    ws.destroy();
    try { await fsp.unlink(tmp); } catch {}
    throw e;
  }
}

export function criarFabricaAnexos({
  pastaDados = path.join(PASTA_APP, 'fabrica-anexos'),
  obterGDrive = () => null,
  log = () => {},
} = {}) {
  let ultimoPruneMs = 0;

  function pastaDoLote(loteId) {
    const id = String(loteId || '').trim();
    if (!LOTE_RE.test(id)) return null;
    const root = path.resolve(pastaDados);
    const alvo = path.resolve(root, id);
    if (!alvo.startsWith(root + path.sep)) return null;
    return alvo;
  }

  function lerManifesto(loteId) {
    const p = pastaDoLote(loteId);
    if (!p) return null;
    const arq = path.join(p, 'anexos.json');
    if (!fs.existsSync(arq)) return null;
    return lerJsonSeguro(arq, null);
  }

  function gravarManifesto(loteId, manifesto) {
    const p = pastaDoLote(loteId);
    if (!p) return null;
    manifesto.atualizadoEm = new Date().toISOString();
    gravarJsonAtomico(path.join(p, 'anexos.json'), manifesto);
    return manifesto;
  }

  function resumoPublico(manifesto) {
    if (!manifesto) return null;
    const arquivos = (manifesto.arquivos || []).map((a) => ({
      id: a.id,
      nome: a.nomeOriginal,
      nomeSalvo: a.nomeSalvo,
      tipo: a.tipo,
      tamanhoBytes: a.tamanhoBytes || 0,
      paginas: a.paginas || 0,
      charsTexto: (a.texto || '').length,
      previaTexto: (a.texto || '').slice(0, 600),
      aviso: a.aviso || '',
      criadoEm: a.criadoEm || '',
    }));
    const imagens = (manifesto.imagens || []).map((im) => ({
      id: im.id,
      arquivoId: im.arquivoId || '',
      nome: im.nome,
      nomeOriginal: im.nomeOriginal || im.nome,
      pagina: im.pagina || null,
      url: `/api/fabrica/anexos/${encodeURIComponent(manifesto.loteId)}/img/${encodeURIComponent(im.nome)}`,
    }));
    const textoTotalChars = (manifesto.arquivos || []).reduce((acc, a) => acc + (a.texto ? a.texto.length : 0), 0);
    return {
      loteId: manifesto.loteId,
      nomeCriativo: manifesto.nomeCriativo || '',
      arquivos,
      imagens,
      textoTotalChars,
      drive: manifesto.drive || null,
    };
  }

  function podarLotesAntigos() {
    const agora = Date.now();
    if (agora - ultimoPruneMs < PRUNE_INTERVALO_MS) return;
    ultimoPruneMs = agora;
    try {
      if (!fs.existsSync(pastaDados)) return;
      for (const ent of fs.readdirSync(pastaDados, { withFileTypes: true })) {
        if (!ent.isDirectory() || !LOTE_RE.test(ent.name)) continue;
        const p = path.join(pastaDados, ent.name);
        const st = fs.statSync(p);
        if (agora - st.mtimeMs > PRUNE_MAX_IDADE_MS) {
          fs.rmSync(p, { recursive: true, force: true });
        }
      }
    } catch {}
  }

  function resumoParaPrompt(loteId) {
    const m = lerManifesto(loteId);
    if (!m) return null;
    const blocos = [];
    const documentos = [];
    for (const a of (m.arquivos || [])) {
      if (a.tipo !== 'imagem') {
        documentos.push({
          nomeOriginal: a.nomeOriginal,
          paginas: a.paginas || 0,
          charsTexto: (a.texto || '').length,
        });
      }
      if (a.texto && a.texto.trim()) {
        blocos.push(`--- ${a.nomeOriginal} ---\n${a.texto.trim()}`);
      }
    }
    return {
      loteId: m.loteId,
      nomeCriativo: m.nomeCriativo || '',
      textoConsolidado: blocos.join('\n\n').slice(0, MAX_TEXTO_PROMPT),
      imagens: (m.imagens || []).map((im) => ({ nome: im.nome, nomeOriginal: im.nomeOriginal || im.nome })),
      documentos,
      drive: m.drive || null,
    };
  }

  async function aplicarAoProjeto(loteId, pastaProjeto, pedido, { tituloFinal = '' } = {}) {
    const m = lerManifesto(loteId);
    const pLote = pastaDoLote(loteId);
    if (!m || !pLote || !pastaProjeto) return null;

    const dirImagensSrc = path.join(pLote, 'imagens');
    const dirOrigSrc = path.join(pLote, 'originais');
    const dirMateriais = path.join(pastaProjeto, 'materiais');
    await fsp.mkdir(dirMateriais, { recursive: true });

    if (!Array.isArray(pedido.materiais)) pedido.materiais = [];
    const jaSet = new Set(pedido.materiais);
    const imagensCopiadas = [];

    for (const im of (m.imagens || [])) {
      const src = path.join(dirImagensSrc, im.nome);
      if (!fs.existsSync(src)) continue;
      let destNome = sanitizarNomeArquivo(im.nome);
      if (!fs.existsSync(path.join(dirMateriais, destNome))) {
        await fsp.copyFile(src, path.join(dirMateriais, destNome));
      }
      if (!jaSet.has(destNome)) {
        pedido.materiais.push(destNome);
        jaSet.add(destNome);
      }
      imagensCopiadas.push(destNome);
    }

    const blocos = [];
    const documentos = [];
    for (const a of (m.arquivos || [])) {
      if (a.tipo !== 'imagem') {
        documentos.push({
          nomeOriginal: a.nomeOriginal,
          paginas: a.paginas || 0,
          charsTexto: (a.texto || '').length,
        });
      }
      if (a.texto && a.texto.trim()) {
        blocos.push(`=== ${a.nomeOriginal} ===\n${a.texto.trim()}`);
      }
    }
    const textoBook = blocos.join('\n\n').trim();
    if (textoBook) {
      await fsp.writeFile(path.join(pastaProjeto, 'book-conteudo.txt'), textoBook, 'utf8');
    }

    // Caso o Google Drive tenha sido conectado depois do upload, tenta criar a pasta dedicada agora
    const gdrive = obterGDrive?.();
    if (gdrive && !m.drive?.driveFolderId) {
      try {
        const conectado = await gdrive.estaConectado?.();
        if (conectado) {
          const origs = (m.arquivos || [])
            .map((a) => ({ nome: a.nomeOriginal, filePath: path.join(dirOrigSrc, a.nomeSalvo) }))
            .filter((x) => fs.existsSync(x.filePath));
          if (origs.length) {
            const resDrive = await gdrive.enviarMateriaisCriativo({
              nomeCriativo: tituloFinal || m.nomeCriativo || pedido.titulo || 'Criativo',
              driveFolderId: '',
              arquivos: origs,
            });
            if (resDrive?.ok) {
              m.drive = {
                conectado: true,
                pastaNome: resDrive.pastaNome,
                pastaDestino: resDrive.pastaDestino,
                driveFolderId: resDrive.driveFolderId,
                driveFolderUrl: resDrive.driveFolderUrl,
                arquivosEnviados: resDrive.arquivosEnviados,
                erro: null,
              };
              gravarManifesto(loteId, m);
            }
          }
        }
      } catch (e) {
        log(`[fabrica-anexos] sync tardio Drive falhou: ${e.message}`);
      }
    }

    const driveCriativo = m.drive?.driveFolderId
      ? {
        pastaNome: m.drive.pastaNome || tituloFinal || m.nomeCriativo || '',
        pastaDestino: m.drive.pastaDestino || '',
        driveFolderId: m.drive.driveFolderId,
        driveFolderUrl: m.drive.driveFolderUrl || `https://drive.google.com/drive/folders/${m.drive.driveFolderId}`,
      }
      : null;

    return {
      imagensCopiadas,
      documentos,
      temTextoBook: Boolean(textoBook),
      driveCriativo,
    };
  }

  async function rotas(req, res, rota, url, { json }) {
    if (!rota.startsWith('/api/fabrica/anexos')) return false;
    podarLotesAntigos();

    try {
      // PUT /api/fabrica/anexos/upload?loteId=&nome=&criativo=
      if (rota === '/api/fabrica/anexos/upload' && req.method === 'PUT') {
        const nomeRaw = String(url?.searchParams?.get('nome') || '').trim();
        const ext = path.extname(nomeRaw).toLowerCase();
        const ehImg = EXT_IMAGEM.has(ext);
        const ehDoc = EXT_DOC.has(ext);
        if (!nomeRaw || (!ehImg && !ehDoc)) {
          json(res, 400, {
            erro: 'Formato não aceito. Envie PDF, DOCX, TXT, MD, CSV, JSON ou imagens JPG, PNG e WEBP.',
          });
          return true;
        }

        const loteParam = String(url?.searchParams?.get('loteId') || '').trim();
        const loteId = loteParam && LOTE_RE.test(loteParam) ? loteParam : gerarIdCurto('lote');
        const pLote = pastaDoLote(loteId);
        const dirOrig = path.join(pLote, 'originais');
        const dirImg = path.join(pLote, 'imagens');
        await fsp.mkdir(dirOrig, { recursive: true });
        await fsp.mkdir(dirImg, { recursive: true });

        const manifesto = lerManifesto(loteId) || {
          loteId,
          nomeCriativo: '',
          criadoEm: new Date().toISOString(),
          atualizadoEm: new Date().toISOString(),
          arquivos: [],
          imagens: [],
          drive: null,
        };

        if ((manifesto.arquivos || []).length >= MAX_ARQUIVOS_LOTE) {
          json(res, 400, { erro: `Limite de ${MAX_ARQUIVOS_LOTE} arquivos por criativo atingido.` });
          return true;
        }

        const nomeOriginalLimpo = sanitizarNomeArquivo(nomeRaw);
        const nomeSalvo = nomeLivreNaPasta(dirOrig, nomeOriginalLimpo);
        const caminhoOrig = path.join(dirOrig, nomeSalvo);
        const limite = ehImg ? MAX_IMG_BYTES : MAX_DOC_BYTES;

        let tamanhoBytes = 0;
        try {
          tamanhoBytes = await receberStreamArquivo(req, caminhoOrig, limite);
        } catch (e) {
          json(res, e.statusCode || 400, { erro: e.message });
          return true;
        }

        const arqId = gerarIdCurto('arq');
        const criativoParam = String(url?.searchParams?.get('criativo') || '').trim().slice(0, 80);
        if (criativoParam) {
          manifesto.nomeCriativo = criativoParam;
        } else if (!manifesto.nomeCriativo) {
          manifesto.nomeCriativo = limparNomeCriativoDeArquivo(nomeOriginalLimpo);
        }

        let texto = '';
        let paginas = 0;
        let aviso = '';
        const novasImagens = [];

        if (ehImg) {
          const destImg = nomeLivreNaPasta(dirImg, `${arqId}${ext}`);
          const caminhoImg = path.join(dirImg, destImg);
          await fsp.copyFile(caminhoOrig, caminhoImg);
          await otimizarImagemArquivo(caminhoImg);
          novasImagens.push({
            id: gerarIdCurto('img'),
            arquivoId: arqId,
            nome: destImg,
            nomeOriginal: nomeOriginalLimpo,
            pagina: null,
          });
        } else if (EXT_TEXTO.has(ext)) {
          try {
            texto = limparTextoExtraido(await fsp.readFile(caminhoOrig, 'utf8'));
          } catch (e) {
            aviso = `Não consegui ler o texto do arquivo: ${e.message}`;
          }
        } else if (ext === '.docx') {
          try {
            const buf = await fsp.readFile(caminhoOrig);
            const extDocx = extrairZipDocx(buf);
            texto = extDocx.texto;
            for (let i = 0; i < extDocx.imagens.length; i++) {
              const em = extDocx.imagens[i];
              const destImg = nomeLivreNaPasta(dirImg, `${arqId}-img-${i + 1}${em.ext}`);
              const caminhoImg = path.join(dirImg, destImg);
              await fsp.writeFile(caminhoImg, em.buffer);
              await otimizarImagemArquivo(caminhoImg);
              novasImagens.push({
                id: gerarIdCurto('img'),
                arquivoId: arqId,
                nome: destImg,
                nomeOriginal: em.nomeOriginal,
                pagina: null,
              });
            }
          } catch (e) {
            aviso = `Não consegui extrair conteúdo do DOCX: ${String(e.message).slice(0, 140)}`;
          }
        } else if (ext === '.pdf') {
          const extPdf = await extrairPdf(caminhoOrig, dirImg, arqId);
          texto = extPdf.texto;
          paginas = extPdf.paginas;
          aviso = extPdf.aviso;
          for (const im of extPdf.imagens) {
            novasImagens.push({ ...im, arquivoId: arqId });
          }
        }

        manifesto.arquivos.push({
          id: arqId,
          nomeOriginal: nomeOriginalLimpo,
          nomeSalvo,
          tipo: ehImg ? 'imagem' : ext.slice(1),
          tamanhoBytes,
          paginas,
          texto,
          aviso,
          criadoEm: new Date().toISOString(),
        });
        manifesto.imagens.push(...novasImagens);

        // Sincroniza arquivo original na pasta dedicada do criativo no Google Drive (sem bloquear upload local se falhar)
        const gdrive = obterGDrive?.();
        if (gdrive) {
          try {
            const resDrive = await gdrive.enviarMateriaisCriativo({
              nomeCriativo: manifesto.nomeCriativo,
              driveFolderId: manifesto.drive?.driveFolderId || '',
              arquivos: [{ nome: nomeOriginalLimpo, filePath: caminhoOrig }],
            });
            if (resDrive?.ok) {
              const ant = Array.isArray(manifesto.drive?.arquivosEnviados) ? manifesto.drive.arquivosEnviados : [];
              const merged = [...new Set([...ant, ...(resDrive.arquivosEnviados || [])])];
              manifesto.drive = {
                conectado: true,
                pastaNome: resDrive.pastaNome,
                pastaDestino: resDrive.pastaDestino,
                driveFolderId: resDrive.driveFolderId,
                driveFolderUrl: resDrive.driveFolderUrl,
                arquivosEnviados: merged,
                erro: null,
              };
            } else if (resDrive?.conectado === false) {
              manifesto.drive = { conectado: false, motivo: resDrive.motivo || 'Google Drive não conectado.' };
            }
          } catch (e) {
            manifesto.drive = {
              ...(manifesto.drive || {}),
              conectado: true,
              erro: String(e?.message || 'Falha ao enviar para o Google Drive.').slice(0, 180),
            };
            log(`[fabrica-anexos] erro ao sincronizar Drive (${nomeOriginalLimpo}): ${e.message}`);
          }
        }

        gravarManifesto(loteId, manifesto);
        log(`[fabrica-anexos] lote=${loteId} arq=${nomeOriginalLimpo} tipo=${ehImg ? 'imagem' : ext.slice(1)} imgs=${novasImagens.length} chars=${texto.length}`);
        json(res, 200, resumoPublico(manifesto));
        return true;
      }

      // GET /api/fabrica/anexos/<loteId>/img/<arquivo>
      const mImg = rota.match(/^\/api\/fabrica\/anexos\/([a-z0-9-]{4,64})\/img\/([^/]+)$/);
      if (mImg && req.method === 'GET') {
        const pLote = pastaDoLote(mImg[1]);
        if (!pLote) { res.writeHead(404); res.end(); return true; }
        let nome = '';
        try { nome = decodeURIComponent(mImg[2]); } catch { res.writeHead(400); res.end(); return true; }
        if (!nome || nome.includes('/') || nome.includes('\\') || nome.includes('..') || nome.includes('\0')) {
          res.writeHead(404); res.end(); return true;
        }
        const root = path.resolve(pLote, 'imagens');
        const target = path.resolve(root, nome);
        const ext = path.extname(target).toLowerCase();
        const mime = MIME_POR_EXT[ext];
        if (!mime || !target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
          res.writeHead(404); res.end(); return true;
        }
        const buf = await fsp.readFile(target);
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'private, max-age=3600', 'Content-Length': buf.length });
        res.end(buf);
        return true;
      }

      // DELETE /api/fabrica/anexos/<loteId>/item/<itemId>
      const mDelItem = rota.match(/^\/api\/fabrica\/anexos\/([a-z0-9-]{4,64})\/item\/([a-z0-9-]+)$/);
      if (mDelItem && req.method === 'DELETE') {
        const [, loteId, itemId] = mDelItem;
        const pLote = pastaDoLote(loteId);
        const m = lerManifesto(loteId);
        if (!pLote || !m) { json(res, 404, { erro: 'Lote de anexos não encontrado.' }); return true; }

        if (itemId.startsWith('arq-')) {
          const idx = (m.arquivos || []).findIndex((a) => a.id === itemId);
          if (idx >= 0) {
            const [rem] = m.arquivos.splice(idx, 1);
            try { await fsp.unlink(path.join(pLote, 'originais', rem.nomeSalvo)); } catch {}
            const imgsRem = (m.imagens || []).filter((im) => im.arquivoId === itemId);
            for (const im of imgsRem) {
              try { await fsp.unlink(path.join(pLote, 'imagens', im.nome)); } catch {}
            }
            m.imagens = (m.imagens || []).filter((im) => im.arquivoId !== itemId);
          }
        } else {
          const idx = (m.imagens || []).findIndex((im) => im.id === itemId);
          if (idx >= 0) {
            const [rem] = m.imagens.splice(idx, 1);
            try { await fsp.unlink(path.join(pLote, 'imagens', rem.nome)); } catch {}
          }
        }

        gravarManifesto(loteId, m);
        json(res, 200, resumoPublico(m));
        return true;
      }

      // GET / DELETE /api/fabrica/anexos/<loteId>
      const mLote = rota.match(/^\/api\/fabrica\/anexos\/([a-z0-9-]{4,64})$/);
      if (mLote && req.method === 'GET') {
        const m = lerManifesto(mLote[1]);
        if (!m) { json(res, 404, { erro: 'Lote de anexos não encontrado.' }); return true; }
        json(res, 200, resumoPublico(m));
        return true;
      }
      if (mLote && req.method === 'DELETE') {
        const pLote = pastaDoLote(mLote[1]);
        if (pLote && fs.existsSync(pLote)) {
          await fsp.rm(pLote, { recursive: true, force: true });
        }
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
    resumoParaPrompt,
    aplicarAoProjeto,
    lerManifesto,
  };
}
