// imobOS Studio — Executor HTTP direto para LLMs via chave de API (Gemini, OpenAI e Anthropic).
// Zero dependências externas: usa apenas Node 24 nativo (fetch, node:fs, node:path, node:child_process).
// Suporta:
//   - modo: 'pergunta' (roteiro, YouTube, teste de conexão): 1 chamada HTTP direta sem ferramentas.
//   - modo: 'agente'   (edição de vídeo / cortes / carrossel): loop de até 25 turnos com
//     ferramentas confinadas a `cwd` (read_file, write_file, edit_file, list_dir, run_node).
// Segurança:
//   - Chaves trafegam somente em headers HTTP (x-goog-api-key, Authorization: Bearer, x-api-key).
//   - Caminho de arquivo validado para impedir escape fora de `cwd` (bloqueia `../`).
//   - `run_node` executa apenas `process.execPath` com array de argumentos (sem shell: true).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MAX_AGENT_TURNS = 25;
const MAX_TOOL_OUTPUT = 24_000;
const REQUEST_TIMEOUT_MS = 180_000;
const NODE_TIMEOUT_MS = 180_000;

const SYSTEM_BASE_AGENTE = [
  'Você é o assistente de edição de vídeo do imobOS Studio.',
  'Trabalhe de forma autônoma em português do Brasil usando as ferramentas disponíveis (read_file, write_file, edit_file, list_dir, run_node).',
  'Leia o CLAUDE.md e os guias em .claude/skills/<skill>/SKILL.md antes de montar edicao.json. Use barras normais (/) nos caminhos em Linux.',
  'Regras de segurança: acesse apenas arquivos dentro do diretório do projeto; em run_node passe apenas argumentos para o Node.js (ex.: ["motor/transcrever.mjs", "--pasta", "video-x"]).',
  'Antes de cada ação importante, escreva uma frase curta em português explicando o que está fazendo.',
  'Ao concluir, entregue um resumo objetivo em português.',
].join('\n');

const SYSTEM_BASE_IMAGEM = [
  'Você é o diretor de arte do imobOS Studio desenhando imagens por código.',
  'Trabalhe apenas dentro da pasta atual usando read_file, write_file, edit_file, list_dir e run_node.',
  'Escreva imagem.html (HTML/SVG/Canvas/three.js) e execute exclusivamente run_node com args: ["desenhar.mjs"].',
  'Defina window.PRONTO = true quando a cena estiver desenhada. Use barras normais (/) nos caminhos em Linux.',
  'Ao concluir, responda apenas PRONTO (ou explique o motivo em uma frase curta em português).',
].join('\n');

const TOOL_SPECS = [
  {
    name: 'list_dir',
    description: 'Lista arquivos e subpastas dentro de um diretório relativo ao projeto.',
    parameters: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: 'Caminho relativo (padrão ".")' },
      },
    },
  },
  {
    name: 'read_file',
    description: 'Lê o conteúdo UTF-8 de um arquivo relativo ao projeto.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Caminho relativo do arquivo' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Cria ou sobrescreve um arquivo UTF-8 relativo ao projeto.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Caminho relativo do arquivo' },
        content: { type: 'string', description: 'Conteúdo completo a gravar' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Substitui uma ocorrência exata de texto em um arquivo UTF-8 do projeto.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Caminho relativo do arquivo' },
        target: { type: 'string', description: 'Trecho exato existente' },
        replacement: { type: 'string', description: 'Novo trecho substituto' },
      },
      required: ['path', 'target', 'replacement'],
    },
  },
  {
    name: 'run_node',
    description: 'Executa um script Node.js dentro do projeto sem shell (ex.: args: ["motor/editar.mjs", "--pasta", "video-x"]).',
    parameters: {
      type: 'object',
      properties: {
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Lista de argumentos passados ao binário node',
        },
        description: { type: 'string', description: 'Resumo curto em português do comando' },
      },
      required: ['args'],
    },
  },
];

function tk(entrada = 0, saida = 0, cache = 0) {
  const e = Math.max(0, Number(entrada) || 0);
  const s = Math.max(0, Number(saida) || 0);
  const c = Math.max(0, Number(cache) || 0);
  return { entrada: e, saida: s, cache: c, total: e + s + c };
}

export function resolverCaminhoSeguro(cwd, relPath) {
  const root = path.resolve(cwd || '.');
  const raw = String(relPath ?? '.').trim();
  if (!raw || raw.includes('\0')) throw new Error('Caminho inválido.');
  const norm = process.platform !== 'win32' ? raw.replace(/\\/g, '/') : raw;
  const target = path.resolve(root, norm);
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Acesso negado fora da pasta do projeto: ${raw}`);
  }
  return target;
}

function normalizeToolEvent(name, args = {}) {
  if (name === 'run_node') {
    const cmd = Array.isArray(args.args) ? `node ${args.args.join(' ')}` : 'node';
    return { nome: 'Bash', input: { command: cmd, description: String(args.description || '') } };
  }
  if (name === 'read_file') return { nome: 'Read', input: { file_path: String(args.path || '') } };
  if (name === 'write_file') return { nome: 'Write', input: { file_path: String(args.path || '') } };
  if (name === 'edit_file') return { nome: 'Edit', input: { file_path: String(args.path || '') } };
  if (name === 'list_dir') return { nome: 'Glob', input: { path: String(args.dir || '.') } };
  return { nome: String(name || 'tool'), input: args };
}

function truncate(text) {
  const s = String(text ?? '');
  return s.length > MAX_TOOL_OUTPUT ? `${s.slice(0, MAX_TOOL_OUTPUT)}\n...[cortado]` : s;
}

function normalizeNodeArg(arg) {
  const s = String(arg);
  if (process.platform === 'win32') return s;
  if (/^(?:motor|projetos|cenas|estilos|fontes|trabalho|carrossel|cortes)\\/i.test(s) || (s.includes('\\') && /\.(?:mjs|js|json|mp4|png|jpe?g|webp|txt|md)$/i.test(s))) {
    return s.replace(/\\/g, '/');
  }
  return s;
}

function execNodeScript(cwd, args, signal, onChild, { imagemOnly = false } = {}) {
  return new Promise((resolve) => {
    const cleanArgs = Array.isArray(args) ? args.map(normalizeNodeArg) : [];
    if (!cleanArgs.length || cleanArgs.some((a) => a.includes('\0'))) {
      return resolve({ ok: false, error: 'Argumentos inválidos para run_node.' });
    }
    if (imagemOnly && (cleanArgs.length !== 1 || path.basename(cleanArgs[0]) !== 'desenhar.mjs')) {
      return resolve({ ok: false, error: 'No modo imagem, run_node só permite executar ["desenhar.mjs"].' });
    }
    let child;
    try {
      child = spawn(process.execPath, cleanArgs, {
        cwd: path.resolve(cwd),
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal,
      });
    } catch (err) {
      return resolve({ ok: false, error: err.message });
    }
    onChild?.(child);
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => { try { child.kill('SIGTERM'); } catch {} }, NODE_TIMEOUT_MS);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { stdout = (stdout + d).slice(-MAX_TOOL_OUTPUT); });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-MAX_TOOL_OUTPUT); });
    child.on('error', (err) => {
      clearTimeout(timer);
      onChild?.(null);
      resolve({ ok: false, error: err.message, stdout, stderr });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      onChild?.(null);
      resolve({ ok: code === 0, exitCode: code, stdout: truncate(stdout), stderr: truncate(stderr) });
    });
  });
}

async function runTool(name, rawArgs, cwd, signal, onChild, opts = {}) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  try {
    if (name === 'list_dir') {
      const target = resolverCaminhoSeguro(cwd, args.dir || '.');
      const entries = fs.readdirSync(target, { withFileTypes: true }).slice(0, 300);
      return {
        ok: true,
        entries: entries.map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' })),
      };
    }
    if (name === 'read_file') {
      const target = resolverCaminhoSeguro(cwd, args.path);
      return { ok: true, content: truncate(fs.readFileSync(target, 'utf8')) };
    }
    if (name === 'write_file') {
      const target = resolverCaminhoSeguro(cwd, args.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(args.content ?? ''), 'utf8');
      return { ok: true, path: String(args.path) };
    }
    if (name === 'edit_file') {
      const target = resolverCaminhoSeguro(cwd, args.path);
      const current = fs.readFileSync(target, 'utf8');
      const needle = String(args.target ?? '');
      if (!needle || !current.includes(needle)) {
        return { ok: false, error: 'Trecho target não encontrado no arquivo.' };
      }
      fs.writeFileSync(target, current.replace(needle, String(args.replacement ?? '')), 'utf8');
      return { ok: true, path: String(args.path) };
    }
    if (name === 'run_node') {
      return await execNodeScript(cwd, args.args, signal, onChild, opts);
    }
    return { ok: false, error: `Ferramenta desconhecida: ${name}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function fetchJsonWithTimeout(fetchImpl, url, init, outerSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Tempo limite excedido ao consultar a API.')), REQUEST_TIMEOUT_MS);
  const onOuterAbort = () => controller.abort(outerSignal.reason || new Error('Cancelado.'));
  if (outerSignal) {
    if (outerSignal.aborted) {
      clearTimeout(timer);
      throw new Error('Cancelado.');
    }
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }
  try {
    const resp = await fetchImpl(url, { ...init, signal: controller.signal });
    const text = await resp.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch {}
    if (!resp.ok) {
      const apiMsg =
        body?.error?.message ||
        body?.message ||
        (typeof body?.error === 'string' ? body.error : '') ||
        text.slice(0, 400) ||
        `HTTP ${resp.status}`;
      const err = new Error(`HTTP ${resp.status}: ${apiMsg}`);
      err.status = resp.status;
      throw err;
    }
    return body || {};
  } finally {
    clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
  }
}

function geminiTools() {
  return [{
    functionDeclarations: TOOL_SPECS.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    })),
  }];
}

function openaiTools() {
  return TOOL_SPECS.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

function anthropicTools() {
  return TOOL_SPECS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));
}

async function runGemini({ apiKey, model, modo, prompt, cwd, aoEvento, fetchImpl, signal, onChild }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
  const contents = [{ role: 'user', parts: [{ text: prompt }] }];
  const usaFerramentas = modo === 'agente' || modo === 'imagem';
  const maxTurns = modo === 'agente' ? MAX_AGENT_TURNS : modo === 'imagem' ? 12 : 1;
  const sysPrompt = modo === 'imagem' ? SYSTEM_BASE_IMAGEM : SYSTEM_BASE_AGENTE;
  let finalText = '';
  let tokens = tk();
  let turnos = 0;

  for (let i = 0; i < maxTurns; i++) {
    turnos += 1;
    const payload = {
      contents,
      ...(usaFerramentas
        ? { systemInstruction: { parts: [{ text: sysPrompt }] }, tools: geminiTools() }
        : {}),
    };
    const data = await fetchJsonWithTimeout(fetchImpl, url, { method: 'POST', headers, body: JSON.stringify(payload) }, signal);
    const um = data.usageMetadata || {};
    if (um.promptTokenCount || um.candidatesTokenCount) {
      const turnTk = tk(um.promptTokenCount, um.candidatesTokenCount, um.cachedContentTokenCount);
      tokens = tk(tokens.entrada + turnTk.entrada, tokens.saida + turnTk.saida, tokens.cache + turnTk.cache);
      aoEvento({ tipo: 'tokens', ...tokens });
    }
    const candidate = data.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const textChunks = parts.filter((p) => typeof p.text === 'string' && p.text).map((p) => p.text);
    const fnCalls = parts.filter((p) => p.functionCall && p.functionCall.name);

    if (textChunks.length) {
      const joined = textChunks.join('');
      finalText = joined;
      if (modo === 'pergunta') aoEvento({ tipo: 'delta', texto: joined });
      else aoEvento({ tipo: 'mensagem', texto: joined });
    }

    if (!usaFerramentas || !fnCalls.length) break;

    contents.push({ role: 'model', parts });
    const responseParts = [];
    for (const part of fnCalls) {
      const call = part.functionCall;
      aoEvento({ tipo: 'ferramenta', ...normalizeToolEvent(call.name, call.args || {}) });
      const result = await runTool(call.name, call.args || {}, cwd, signal, onChild, { imagemOnly: modo === 'imagem' });
      responseParts.push({ functionResponse: { name: call.name, response: result } });
    }
    contents.push({ role: 'user', parts: responseParts });
  }
  return { texto: finalText.trim(), turnos, tokens };
}

async function runOpenAI({ apiKey, model, modo, prompt, cwd, aoEvento, fetchImpl, signal, onChild }) {
  const url = 'https://api.openai.com/v1/chat/completions';
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
  const usaFerramentas = modo === 'agente' || modo === 'imagem';
  const sysPrompt = modo === 'imagem' ? SYSTEM_BASE_IMAGEM : SYSTEM_BASE_AGENTE;
  const messages = [
    ...(usaFerramentas ? [{ role: 'system', content: sysPrompt }] : []),
    { role: 'user', content: prompt },
  ];
  const maxTurns = modo === 'agente' ? MAX_AGENT_TURNS : modo === 'imagem' ? 12 : 1;
  let finalText = '';
  let tokens = tk();
  let turnos = 0;

  for (let i = 0; i < maxTurns; i++) {
    turnos += 1;
    const payload = {
      model,
      messages,
      ...(usaFerramentas ? { tools: openaiTools(), tool_choice: 'auto' } : {}),
    };
    const data = await fetchJsonWithTimeout(fetchImpl, url, { method: 'POST', headers, body: JSON.stringify(payload) }, signal);
    const u = data.usage || {};
    if (u.prompt_tokens || u.completion_tokens) {
      const turnTk = tk(u.prompt_tokens, u.completion_tokens, u.prompt_tokens_details?.cached_tokens);
      tokens = tk(tokens.entrada + turnTk.entrada, tokens.saida + turnTk.saida, tokens.cache + turnTk.cache);
      aoEvento({ tipo: 'tokens', ...tokens });
    }
    const msg = data.choices?.[0]?.message || {};
    if (typeof msg.content === 'string' && msg.content) {
      finalText = msg.content;
      if (modo === 'pergunta') aoEvento({ tipo: 'delta', texto: msg.content });
      else aoEvento({ tipo: 'mensagem', texto: msg.content });
    }
    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!usaFerramentas || !toolCalls.length) break;

    messages.push({ role: 'assistant', content: msg.content || null, tool_calls: toolCalls });
    for (const tc of toolCalls) {
      const fnName = tc.function?.name || '';
      let args = {};
      try { args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {}; } catch {}
      aoEvento({ tipo: 'ferramenta', ...normalizeToolEvent(fnName, args) });
      const result = await runTool(fnName, args, cwd, signal, onChild, { imagemOnly: modo === 'imagem' });
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
    }
  }
  return { texto: finalText.trim(), turnos, tokens };
}

async function runAnthropic({ apiKey, model, modo, prompt, cwd, aoEvento, fetchImpl, signal, onChild }) {
  const url = 'https://api.anthropic.com/v1/messages';
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };
  const usaFerramentas = modo === 'agente' || modo === 'imagem';
  const sysPrompt = modo === 'imagem' ? SYSTEM_BASE_IMAGEM : SYSTEM_BASE_AGENTE;
  const messages = [{ role: 'user', content: prompt }];
  const maxTurns = modo === 'agente' ? MAX_AGENT_TURNS : modo === 'imagem' ? 12 : 1;
  let finalText = '';
  let tokens = tk();
  let turnos = 0;

  for (let i = 0; i < maxTurns; i++) {
    turnos += 1;
    const payload = {
      model,
      max_tokens: 8192,
      messages,
      ...(usaFerramentas ? { system: sysPrompt, tools: anthropicTools() } : {}),
    };
    const data = await fetchJsonWithTimeout(fetchImpl, url, { method: 'POST', headers, body: JSON.stringify(payload) }, signal);
    const u = data.usage || {};
    if (u.input_tokens || u.output_tokens) {
      const turnTk = tk(u.input_tokens, u.output_tokens, u.cache_read_input_tokens);
      tokens = tk(tokens.entrada + turnTk.entrada, tokens.saida + turnTk.saida, tokens.cache + turnTk.cache);
      aoEvento({ tipo: 'tokens', ...tokens });
    }
    const blocks = Array.isArray(data.content) ? data.content : [];
    const textChunks = blocks.filter((b) => b.type === 'text' && typeof b.text === 'string' && b.text).map((b) => b.text);
    const toolUses = blocks.filter((b) => b.type === 'tool_use' && b.name);

    if (textChunks.length) {
      const joined = textChunks.join('');
      finalText = joined;
      if (modo === 'pergunta') aoEvento({ tipo: 'delta', texto: joined });
      else aoEvento({ tipo: 'mensagem', texto: joined });
    }

    if (!usaFerramentas || !toolUses.length) break;

    messages.push({ role: 'assistant', content: blocks });
    const toolResults = [];
    for (const tu of toolUses) {
      aoEvento({ tipo: 'ferramenta', ...normalizeToolEvent(tu.name, tu.input || {}) });
      const result = await runTool(tu.name, tu.input || {}, cwd, signal, onChild, { imagemOnly: modo === 'imagem' });
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify(result),
        is_error: !result.ok,
      });
    }
    messages.push({ role: 'user', content: toolResults });
  }
  return { texto: finalText.trim(), turnos, tokens };
}

export function rodarApiLlm({
  provider,
  apiKey,
  model,
  modo = 'pergunta',
  prompt,
  cwd = process.cwd(),
  aoEvento = () => {},
  fetchImpl = globalThis.fetch,
}) {
  const controller = new AbortController();
  let activeChild = null;
  const proc = {
    pid: null,
    kill() {
      controller.abort(new Error('Cancelado.'));
      if (activeChild) {
        try { activeChild.kill('SIGTERM'); } catch {}
      }
    },
  };

  const fim = (async () => {
    const prov = String(provider || '').trim().toLowerCase();
    const key = String(apiKey || '').trim();
    const mod = String(model || '').trim();
    if (!key) {
      return {
        codigo: 1, ok: false, texto: '', custo: null, turnos: null, tokens: null, negados: [],
        erros: [`Chave de API não configurada para ${prov}. Abra Assistentes de IA e salve sua chave.`],
        stderr: 'missing api key', sessao: null, limite: null,
      };
    }
    if (!mod) {
      return {
        codigo: 1, ok: false, texto: '', custo: null, turnos: null, tokens: null, negados: [],
        erros: [`Selecione um modelo para ${prov} antes de continuar.`],
        stderr: 'missing model', sessao: null, limite: null,
      };
    }

    aoEvento({ tipo: 'init', modelo: mod });
    aoEvento({ tipo: 'pensando' });

    try {
      const args = { apiKey: key, model: mod, modo, prompt, cwd, aoEvento, fetchImpl, signal: controller.signal, onChild: (c) => { activeChild = c; } };
      let res;
      if (prov === 'gemini') res = await runGemini(args);
      else if (prov === 'openai') res = await runOpenAI(args);
      else if (prov === 'anthropic') res = await runAnthropic(args);
      else throw new Error(`Provedor HTTP não suportado: ${prov}`);

      return {
        codigo: 0,
        ok: true,
        texto: res.texto,
        custo: null,
        turnos: res.turnos,
        tokens: res.tokens.total ? res.tokens : null,
        negados: [],
        erros: [],
        stderr: '',
        sessao: null,
        limite: null,
      };
    } catch (err) {
      const msg = String(err?.message || err);
      aoEvento({ tipo: 'erro', texto: msg });
      return {
        codigo: 1,
        ok: false,
        texto: '',
        custo: null,
        turnos: null,
        tokens: null,
        negados: [],
        erros: [msg],
        stderr: msg,
        sessao: null,
        limite: null,
      };
    }
  })();

  return { proc, fim };
}
