// Módulo YouTube — cofre de segredos (credenciais do Google Cloud e tokens OAuth).
// Usa o DPAPI do Windows (o mesmo cofre que o Chrome/Edge usam para senhas): o arquivo cofre.dat só abre
// na MESMA conta de usuário do Windows; copiado para outro PC/usuário, não abre. Nada fica em texto puro.
// Os dados vão para o PowerShell pela entrada padrão (stdin), nunca pela linha de comando.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { pastaDados } from './armazem.mjs';

const ENTROPIA_PADRAO = 'VolktraEditor-YouTube-v1';
const MAGIC_VLT1 = Buffer.from('VLT1', 'ascii');

function lerChaveMestraEnv() {
  const filePath = String(process.env.STUDIO_VAULT_KEY_FILE || '').trim();
  if (filePath && fs.existsSync(filePath)) {
    try {
      const content = fs.readFileSync(filePath, 'utf8').trim();
      if (content) return content;
    } catch {}
  }
  return String(process.env.STUDIO_VAULT_KEY || '').trim();
}

function derivarChaveVault(chaveMestra, entropia) {
  const ikm = Buffer.from(String(chaveMestra), 'utf8');
  const salt = Buffer.from(String(entropia || ENTROPIA_PADRAO), 'utf8');
  const info = Buffer.from('imobos-studio-vault-v1', 'utf8');
  return Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, 32));
}

function cifrarAesGcm(buffer, chaveMestra, entropia) {
  const key = derivarChaveVault(chaveMestra, entropia);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC_VLT1, iv, tag, ct]);
}

function decifrarAesGcm(blob, chaveMestra, entropia) {
  if (!Buffer.isBuffer(blob) || blob.length < 4 + 12 + 16) {
    throw new Error('Arquivo de cofre inválido ou truncado.');
  }
  if (!blob.subarray(0, 4).equals(MAGIC_VLT1)) {
    throw new Error('Formato de cofre desconhecido.');
  }
  const key = derivarChaveVault(chaveMestra, entropia);
  const iv = blob.subarray(4, 16);
  const tag = blob.subarray(16, 32);
  const ct = blob.subarray(32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

const SCRIPT = (op, ENTROPIA) => `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$entrada = [Console]::In.ReadToEnd().Trim()
$bytes = [Convert]::FromBase64String($entrada)
$ent = [Text.Encoding]::UTF8.GetBytes('${ENTROPIA}')
$escopo = [Security.Cryptography.DataProtectionScope]::CurrentUser
$saida = [Security.Cryptography.ProtectedData]::${op}($bytes, $ent, $escopo)
[Console]::Out.Write([Convert]::ToBase64String($saida))
`;

function dpapi(op, buffer, entropia = ENTROPIA_PADRAO) {
  if (process.platform !== 'win32') return Promise.reject(new Error('O cofre de senhas requer DPAPI (Windows) ou STUDIO_VAULT_KEY (Linux).'));
  return new Promise((ok, falha) => {
    const p = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT(op, entropia)],
      { windowsHide: true, maxBuffer: 20 * 1024 * 1024 }, (erro, stdout) => {
        if (erro) return falha(new Error(`Cofre do Windows falhou (${op === 'Protect' ? 'gravar' : 'ler'}).`));
        ok(Buffer.from(String(stdout).trim(), 'base64'));
      });
    p.stdin.end(buffer.toString('base64'));
  });
}

/** Cofre em memória + arquivo cifrado. `cifrar`/`decifrar` trocáveis nos testes.
 *  No Linux/servidor usa AES-256-GCM com `STUDIO_VAULT_KEY` / `STUDIO_VAULT_KEY_FILE`.
 *  No Windows sem chave mestra preserva DPAPI nativo.
 *  area/entropia: o mesmo cofre serve a área Instagram/IAs (outro arquivo e outra entropia). */
export function criarCofre({
  arquivo = path.join(pastaDados(), 'cofre.dat'),
  area = 'YouTube',
  entropia = ENTROPIA_PADRAO,
  chaveMestra = null,
  cifrar = null,
  decifrar = null,
} = {}) {
  const mk = () => chaveMestra || lerChaveMestraEnv();
  const enc = cifrar || ((b) => {
    const k = mk();
    if (k) return Promise.resolve(cifrarAesGcm(b, k, entropia));
    return dpapi('Protect', b, entropia);
  });
  const dec = decifrar || ((b) => {
    const k = mk();
    if (k) return Promise.resolve(decifrarAesGcm(b, k, entropia));
    return dpapi('Unprotect', b, entropia);
  });

  let dados = null;      // { chave: valor } decifrado, só em memória
  let fila = Promise.resolve();

  async function carregar() {
    if (dados) return dados;
    if (!fs.existsSync(arquivo)) return (dados = {});
    try { dados = JSON.parse((await dec(fs.readFileSync(arquivo))).toString('utf8')); }
    catch { throw new Error(`Não consegui abrir o cofre da área ${area} (chave diferente ou arquivo corrompido?). Apague as credenciais e cadastre de novo.`); }
    return dados;
  }
  async function salvar() {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const cifrado = await enc(Buffer.from(JSON.stringify(dados), 'utf8'));
    const temp = arquivo + '.parcial';
    fs.writeFileSync(temp, cifrado, { mode: 0o600 });
    fs.renameSync(temp, arquivo);
  }
  // gravações em fila (duas ao mesmo tempo não se atropelam)
  const emFila = (fn) => (fila = fila.then(fn, fn));

  return {
    async ler(chave) { return (await carregar())[chave] ?? null; },
    gravar(chave, valor) { return emFila(async () => { await carregar(); dados[chave] = valor; await salvar(); }); },
    apagar(chave) { return emFila(async () => { await carregar(); delete dados[chave]; await salvar(); }); },
    /** apaga o cofre inteiro (quando o arquivo é de outra conta e não abre) */
    zerar() { return emFila(async () => { dados = {}; fs.rmSync(arquivo, { force: true }); }); },
  };
}
