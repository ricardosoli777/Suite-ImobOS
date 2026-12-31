import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type CoreRole = "superadmin" | "admin" | "manager" | "agent";

export type CoreOidcBinding = {
  issuer: string;
  subject: string;
  email: string;
  name: string;
  role: CoreRole;
  status: "active" | "disabled";
  verified: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CoreOidcAuthState = {
  nonce: string;
  codeVerifier: string;
  expiresAtMs: number;
};

export type CoreSessionRecord = {
  sid: string;
  issuer: string;
  subject: string;
  email: string;
  name: string;
  role: CoreRole;
  createdAtMs: number;
  idleExpiresAtMs: number;
  absExpiresAtMs: number;
};

export type ZodMemoryCategory = "preferencia" | "operacao" | "estilo" | "equipe" | "regra";

export type ZodMemoryEntry = {
  id: string;
  text: string;
  category: ZodMemoryCategory;
  createdAt: string;
  updatedAt: string;
};

const ZOD_MEMORY_CATEGORIES: ReadonlySet<ZodMemoryCategory> = new Set([
  "preferencia",
  "operacao",
  "estilo",
  "equipe",
  "regra",
]);
const MAX_ZOD_MEMORIES_PER_USER = 40;
const MAX_ZOD_MEMORY_CHARS = 240;

export type WhatsappBriefingVault = {
  enabled: boolean;
  timeBrt: string;
  phoneEnc: string | null;
  instanceId: string;
  lastSentDateBrt: string | null;
  lastStatus: string | null;
  updatedAt: string | null;
};

type CoreVaultData = {
  version: 1;
  neural: {
    geminiApiKeyEnc: string | null;
    voice: string;
    updatedAt: string | null;
  };
  bindings: Record<string, CoreOidcBinding>;
  authStates: Record<string, CoreOidcAuthState>;
  sessions: Record<string, CoreSessionRecord>;
  zodMemories: Record<string, ZodMemoryEntry[]>;
  whatsappBriefing?: WhatsappBriefingVault;
};

export const CORE_SESSION_IDLE_MS = 1800 * 1000; // 30 min (MP-019)
export const CORE_SESSION_ABS_MS = 28800 * 1000; // 8 h (MP-019)
export const CORE_OIDC_STATE_TTL_MS = 300 * 1000; // 5 min
const DEFAULT_VOICE = "Algenib";

function getVaultFilePath(): string {
  const dir = (process.env.CORE_DATA_DIR ?? "").trim() || "/app/data";
  return path.join(dir, "core-vault.json");
}

function readSecretFromEnvOrFile(fileVar: string, valVar: string): string {
  const filePath = (process.env[fileVar] ?? "").trim();
  if (filePath) {
    try {
      const fromFile = fs.readFileSync(filePath, "utf8").trim();
      if (fromFile) return fromFile;
    } catch {
      /* fallback abaixo */
    }
  }
  return (process.env[valVar] ?? "").trim();
}

function getMasterKey(): Buffer {
  const raw =
    readSecretFromEnvOrFile("CORE_VAULT_KEY_FILE", "CORE_VAULT_KEY") ||
    readSecretFromEnvOrFile("OIDC_CLIENT_SECRET_FILE", "OIDC_CLIENT_SECRET");
  if (!raw) {
    throw new Error("CORE_VAULT_KEY não configurada (fail-closed).");
  }
  return createHash("sha256").update(`imobos-core-vault-v1:${raw}`).digest();
}

function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function decryptSecret(encoded: string): string {
  const key = getMasterKey();
  const raw = Buffer.from(encoded, "base64url");
  if (raw.length < 29) {
    throw new Error("Segredo criptografado inválido no cofre.");
  }
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function emptyVault(): CoreVaultData {
  return {
    version: 1,
    neural: {
      geminiApiKeyEnc: null,
      voice: DEFAULT_VOICE,
      updatedAt: null,
    },
    bindings: {},
    authStates: {},
    sessions: {},
    zodMemories: {},
    whatsappBriefing: {
      enabled: false,
      timeBrt: "08:00",
      phoneEnc: null,
      instanceId: "",
      lastSentDateBrt: null,
      lastStatus: null,
      updatedAt: null,
    },
  };
}

function loadVault(): CoreVaultData {
  const filePath = getVaultFilePath();
  if (!fs.existsSync(filePath)) {
    return emptyVault();
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw) as Partial<CoreVaultData>;
  const wb = parsed.whatsappBriefing;
  return {
    version: 1,
    neural: {
      geminiApiKeyEnc: typeof parsed.neural?.geminiApiKeyEnc === "string" ? parsed.neural.geminiApiKeyEnc : null,
      voice: typeof parsed.neural?.voice === "string" && parsed.neural.voice.trim() ? parsed.neural.voice.trim() : DEFAULT_VOICE,
      updatedAt: typeof parsed.neural?.updatedAt === "string" ? parsed.neural.updatedAt : null,
    },
    bindings: parsed.bindings && typeof parsed.bindings === "object" ? { ...parsed.bindings } : {},
    authStates: parsed.authStates && typeof parsed.authStates === "object" ? { ...parsed.authStates } : {},
    sessions: parsed.sessions && typeof parsed.sessions === "object" ? { ...parsed.sessions } : {},
    zodMemories: parsed.zodMemories && typeof parsed.zodMemories === "object" ? { ...parsed.zodMemories } : {},
    whatsappBriefing: {
      enabled: Boolean(wb?.enabled),
      timeBrt: typeof wb?.timeBrt === "string" && /^\d{2}:\d{2}$/.test(wb.timeBrt) ? wb.timeBrt : "08:00",
      phoneEnc: typeof wb?.phoneEnc === "string" ? wb.phoneEnc : null,
      instanceId: typeof wb?.instanceId === "string" ? wb.instanceId : "",
      lastSentDateBrt: typeof wb?.lastSentDateBrt === "string" ? wb.lastSentDateBrt : null,
      lastStatus: typeof wb?.lastStatus === "string" ? wb.lastStatus : null,
      updatedAt: typeof wb?.updatedAt === "string" ? wb.updatedAt : null,
    },
  };
}

function saveVault(data: CoreVaultData): void {
  const filePath = getVaultFilePath();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString("hex")}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 0o600 });
  try {
    fs.chmodSync(tmpPath, 0o600);
  } catch {
    /* Windows/FS sem chmod POSIX */
  }
  fs.renameSync(tmpPath, filePath);
}

function pruneExpired(data: CoreVaultData, nowMs: number): boolean {
  let changed = false;
  for (const [k, st] of Object.entries(data.authStates)) {
    if (!st || st.expiresAtMs <= nowMs) {
      delete data.authStates[k];
      changed = true;
    }
  }
  for (const [sid, sess] of Object.entries(data.sessions)) {
    if (!sess || sess.idleExpiresAtMs <= nowMs || sess.absExpiresAtMs <= nowMs) {
      delete data.sessions[sid];
      changed = true;
    }
  }
  return changed;
}

export function signVaultCookie(value: string, purpose: string): string {
  const key = getMasterKey();
  const sig = createHmac("sha256", key).update(`imobos-core:${purpose}:${value}`).digest("base64url");
  return `${value}.${sig}`;
}

export function verifyVaultCookie(signed: string | undefined, purpose: string): string | null {
  if (!signed || signed.length > 512) return null;
  const idx = signed.lastIndexOf(".");
  if (idx <= 0) return null;
  const value = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  if (!value || !sig) return null;
  let key: Buffer;
  try {
    key = getMasterKey();
  } catch {
    return null;
  }
  const expected = createHmac("sha256", key).update(`imobos-core:${purpose}:${value}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return value;
}

export function maskApiKey(key: string): string {
  const clean = (key ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••";
  const prefix = clean.slice(0, 4);
  const suffix = clean.slice(-4);
  return `${prefix}••••${suffix}`;
}

export function getNeuralPublicConfig(): {
  hasSavedKey: boolean;
  maskedKey: string;
  voice: string;
  updatedAt: string | null;
} {
  let vault: CoreVaultData;
  try {
    vault = loadVault();
  } catch {
    return { hasSavedKey: false, maskedKey: "", voice: DEFAULT_VOICE, updatedAt: null };
  }
  if (!vault.neural.geminiApiKeyEnc) {
    return {
      hasSavedKey: false,
      maskedKey: "",
      voice: vault.neural.voice || DEFAULT_VOICE,
      updatedAt: vault.neural.updatedAt,
    };
  }
  try {
    const plain = decryptSecret(vault.neural.geminiApiKeyEnc);
    return {
      hasSavedKey: Boolean(plain),
      maskedKey: maskApiKey(plain),
      voice: vault.neural.voice || DEFAULT_VOICE,
      updatedAt: vault.neural.updatedAt,
    };
  } catch {
    return {
      hasSavedKey: false,
      maskedKey: "",
      voice: vault.neural.voice || DEFAULT_VOICE,
      updatedAt: vault.neural.updatedAt,
    };
  }
}

export function getSavedGeminiApiKey(): string {
  try {
    const vault = loadVault();
    if (!vault.neural.geminiApiKeyEnc) return "";
    return decryptSecret(vault.neural.geminiApiKeyEnc).trim();
  } catch {
    return "";
  }
}

export function saveNeuralConfig(patch: { apiKey?: string; voice?: string }): void {
  const vault = loadVault();
  if (typeof patch.apiKey === "string" && patch.apiKey.trim()) {
    vault.neural.geminiApiKeyEnc = encryptSecret(patch.apiKey.trim());
  }
  if (typeof patch.voice === "string" && patch.voice.trim()) {
    vault.neural.voice = patch.voice.trim();
  }
  vault.neural.updatedAt = new Date().toISOString();
  saveVault(vault);
}

export function clearSavedGeminiApiKey(): void {
  const vault = loadVault();
  vault.neural.geminiApiKeyEnc = null;
  vault.neural.updatedAt = new Date().toISOString();
  saveVault(vault);
}

function bindingKey(issuer: string, subject: string): string {
  return `${issuer.trim().replace(/\/+$/, "")}|${subject.trim()}`;
}

export function bindCoreIdentity(input: {
  issuer: string;
  subject: string;
  email: string;
  name?: string;
  role: CoreRole;
  status?: "active" | "disabled";
  verified?: boolean;
}): CoreOidcBinding {
  const issuer = input.issuer.trim().replace(/\/+$/, "");
  const subject = input.subject.trim();
  const email = input.email.trim().toLowerCase();
  if (!issuer || !subject || !email) {
    throw new Error("issuer, subject e email são obrigatórios.");
  }
  const vault = loadVault();
  const key = bindingKey(issuer, subject);
  const existing = vault.bindings[key];
  const now = new Date().toISOString();
  const record: CoreOidcBinding = {
    issuer,
    subject,
    email,
    name: (input.name ?? existing?.name ?? "").trim() || email,
    role: input.role,
    status: input.status ?? "active",
    verified: input.verified ?? true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  vault.bindings[key] = record;
  saveVault(vault);
  return record;
}

export function resolveBoundCoreIdentity(issuer: string, subject: string): CoreOidcBinding | null {
  const vault = loadVault();
  const rec = vault.bindings[bindingKey(issuer, subject)];
  if (!rec || !rec.verified || rec.status !== "active") {
    return null;
  }
  return rec;
}

export function createOidcAuthState(): { state: string; nonce: string; codeVerifier: string } {
  const nowMs = Date.now();
  const vault = loadVault();
  pruneExpired(vault, nowMs);
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  vault.authStates[state] = {
    nonce,
    codeVerifier,
    expiresAtMs: nowMs + CORE_OIDC_STATE_TTL_MS,
  };
  saveVault(vault);
  return { state, nonce, codeVerifier };
}

export function consumeOidcAuthState(state: string): { nonce: string; codeVerifier: string } | null {
  const clean = (state ?? "").trim();
  if (!clean) return null;
  const nowMs = Date.now();
  const vault = loadVault();
  const pruned = pruneExpired(vault, nowMs);
  const entry = vault.authStates[clean];
  if (!entry || entry.expiresAtMs <= nowMs) {
    if (pruned || entry) {
      delete vault.authStates[clean];
      saveVault(vault);
    }
    return null;
  }
  delete vault.authStates[clean];
  saveVault(vault);
  return { nonce: entry.nonce, codeVerifier: entry.codeVerifier };
}

export function createCoreSession(binding: CoreOidcBinding): {
  sid: string;
  signedCookie: string;
  expiresAtMs: number;
} {
  const nowMs = Date.now();
  const vault = loadVault();
  pruneExpired(vault, nowMs);
  const sid = randomBytes(32).toString("base64url");
  const absExpiresAtMs = nowMs + CORE_SESSION_ABS_MS;
  const idleExpiresAtMs = Math.min(nowMs + CORE_SESSION_IDLE_MS, absExpiresAtMs);
  vault.sessions[sid] = {
    sid,
    issuer: binding.issuer,
    subject: binding.subject,
    email: binding.email,
    name: binding.name,
    role: binding.role,
    createdAtMs: nowMs,
    idleExpiresAtMs,
    absExpiresAtMs,
  };
  saveVault(vault);
  return {
    sid,
    signedCookie: signVaultCookie(sid, "core-session"),
    expiresAtMs: absExpiresAtMs,
  };
}

export function getValidCoreSession(signedCookie: string | undefined): CoreSessionRecord | null {
  const sid = verifyVaultCookie(signedCookie, "core-session");
  if (!sid) return null;
  const nowMs = Date.now();
  let vault: CoreVaultData;
  try {
    vault = loadVault();
  } catch {
    return null;
  }
  const sess = vault.sessions[sid];
  if (!sess || sess.idleExpiresAtMs <= nowMs || sess.absExpiresAtMs <= nowMs) {
    if (sess) {
      delete vault.sessions[sid];
      saveVault(vault);
    }
    return null;
  }
  const binding = vault.bindings[bindingKey(sess.issuer, sess.subject)];
  if (!binding || !binding.verified || binding.status !== "active") {
    delete vault.sessions[sid];
    saveVault(vault);
    return null;
  }
  // Renova idle somente quando passou > 60s para evitar escritas excessivas
  const nextIdle = Math.min(nowMs + CORE_SESSION_IDLE_MS, sess.absExpiresAtMs);
  if (nextIdle - sess.idleExpiresAtMs > 60_000) {
    sess.idleExpiresAtMs = nextIdle;
    sess.email = binding.email;
    sess.name = binding.name;
    sess.role = binding.role;
    saveVault(vault);
  }
  return { ...sess, email: binding.email, name: binding.name, role: binding.role };
}

export function revokeCoreSession(signedCookie: string | undefined): boolean {
  const sid = verifyVaultCookie(signedCookie, "core-session");
  if (!sid) return false;
  const vault = loadVault();
  if (!vault.sessions[sid]) return false;
  delete vault.sessions[sid];
  saveVault(vault);
  return true;
}

export function revokeCoreSessionsBySubject(issuer: string, subject: string): number {
  const normIss = issuer.trim().replace(/\/+$/, "");
  const normSub = subject.trim();
  const vault = loadVault();
  let removed = 0;
  for (const [sid, sess] of Object.entries(vault.sessions)) {
    if (sess.issuer.trim().replace(/\/+$/, "") === normIss && sess.subject === normSub) {
      delete vault.sessions[sid];
      removed++;
    }
  }
  if (removed > 0) {
    saveVault(vault);
  }
  return removed;
}

export function resolveZodOwnerKey(session: CoreSessionRecord | null): string {
  return session ? bindingKey(session.issuer, session.subject) : "default";
}

function normalizeZodCategory(raw: unknown): ZodMemoryCategory {
  const clean = String(raw ?? "").trim().toLowerCase() as ZodMemoryCategory;
  return ZOD_MEMORY_CATEGORIES.has(clean) ? clean : "preferencia";
}

export function listZodMemories(ownerKey: string): ZodMemoryEntry[] {
  try {
    const vault = loadVault();
    const entries = Array.isArray(vault.zodMemories[ownerKey]) ? vault.zodMemories[ownerKey] : [];
    return entries
      .filter((item): item is ZodMemoryEntry => Boolean(item && typeof item.text === "string" && item.text.trim()))
      .map((item) => ({ ...item }))
      .sort((a, b) => String(a.updatedAt ?? "").localeCompare(String(b.updatedAt ?? "")));
  } catch {
    return [];
  }
}

export function saveZodMemory(
  ownerKey: string,
  input: { text: string; category?: ZodMemoryCategory | string }
): { entry: ZodMemoryEntry; deduplicated: boolean; total: number } {
  const cleanText = String(input.text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ZOD_MEMORY_CHARS);
  if (!cleanText) {
    throw new Error("Texto de memória vazio.");
  }
  const category = normalizeZodCategory(input.category);
  const now = new Date().toISOString();
  const vault = loadVault();
  const current = Array.isArray(vault.zodMemories[ownerKey]) ? [...vault.zodMemories[ownerKey]] : [];
  const existingIdx = current.findIndex(
    (item) => item.text.trim().toLowerCase() === cleanText.toLowerCase()
  );

  let entry: ZodMemoryEntry;
  let deduplicated = false;
  if (existingIdx !== -1) {
    deduplicated = true;
    entry = {
      ...current[existingIdx],
      text: cleanText,
      category,
      updatedAt: now,
    };
    current[existingIdx] = entry;
  } else {
    entry = {
      id: randomBytes(6).toString("hex"),
      text: cleanText,
      category,
      createdAt: now,
      updatedAt: now,
    };
    current.push(entry);
  }

  current.sort((a, b) => String(a.updatedAt ?? "").localeCompare(String(b.updatedAt ?? "")));
  const trimmed =
    current.length > MAX_ZOD_MEMORIES_PER_USER
      ? current.slice(current.length - MAX_ZOD_MEMORIES_PER_USER)
      : current;
  vault.zodMemories[ownerKey] = trimmed;
  saveVault(vault);
  return { entry, deduplicated, total: trimmed.length };
}

export function removeZodMemory(
  ownerKey: string,
  query: { id?: string; term?: string }
): { removed: number; remaining: number } {
  const targetId = String(query.id ?? "").trim();
  const targetTerm = String(query.term ?? "").trim().toLowerCase();
  if (!targetId && !targetTerm) {
    return { removed: 0, remaining: listZodMemories(ownerKey).length };
  }
  const vault = loadVault();
  const current = Array.isArray(vault.zodMemories[ownerKey]) ? vault.zodMemories[ownerKey] : [];
  const kept = current.filter((item) => {
    if (targetId && item.id === targetId) return false;
    if (targetTerm && item.text.toLowerCase().includes(targetTerm)) return false;
    return true;
  });
  const removed = current.length - kept.length;
  if (removed > 0) {
    vault.zodMemories[ownerKey] = kept;
    saveVault(vault);
  }
  return { removed, remaining: kept.length };
}

export function clearZodMemories(ownerKey: string): number {
  const vault = loadVault();
  const current = Array.isArray(vault.zodMemories[ownerKey]) ? vault.zodMemories[ownerKey] : [];
  if (current.length === 0) return 0;
  delete vault.zodMemories[ownerKey];
  saveVault(vault);
  return current.length;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D+/g, "");
  return digits.length >= 4 ? `…${digits.slice(-4)}` : "";
}

export function getWhatsappBriefingPhone(): string | null {
  const vault = loadVault();
  const enc = vault.whatsappBriefing?.phoneEnc;
  if (!enc) return null;
  try {
    return decryptSecret(enc);
  } catch {
    return null;
  }
}

export function getWhatsappBriefingConfig(): {
  enabled: boolean;
  timeBrt: string;
  hasPhone: boolean;
  maskedPhone: string;
  instanceId: string;
  lastSentDateBrt: string | null;
  lastStatus: string | null;
  updatedAt: string | null;
} {
  const vault = loadVault();
  const wb = vault.whatsappBriefing ?? emptyVault().whatsappBriefing!;
  let maskedPhone = "";
  if (wb.phoneEnc) {
    try {
      maskedPhone = maskPhone(decryptSecret(wb.phoneEnc));
    } catch {
      maskedPhone = "";
    }
  }
  return {
    enabled: Boolean(wb.enabled),
    timeBrt: wb.timeBrt || "08:00",
    hasPhone: Boolean(wb.phoneEnc && maskedPhone),
    maskedPhone,
    instanceId: wb.instanceId || "",
    lastSentDateBrt: wb.lastSentDateBrt ?? null,
    lastStatus: wb.lastStatus ?? null,
    updatedAt: wb.updatedAt ?? null,
  };
}

export function saveWhatsappBriefingConfig(patch: {
  enabled?: boolean;
  timeBrt?: string;
  phone?: string;
  clearPhone?: boolean;
  instanceId?: string;
}) {
  const vault = loadVault();
  const cur = vault.whatsappBriefing ?? emptyVault().whatsappBriefing!;
  if (patch.enabled !== undefined) cur.enabled = Boolean(patch.enabled);
  if (patch.timeBrt !== undefined && /^\d{2}:\d{2}$/.test(patch.timeBrt.trim())) {
    const [hh, mm] = patch.timeBrt.trim().split(":").map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) cur.timeBrt = patch.timeBrt.trim();
  }
  if (patch.instanceId !== undefined) cur.instanceId = patch.instanceId.trim().slice(0, 80);
  if (patch.clearPhone) {
    cur.phoneEnc = null;
  } else if (patch.phone !== undefined && patch.phone.trim()) {
    const digits = patch.phone.replace(/\D+/g, "");
    if (digits.length < 10 || digits.length > 15) {
      throw new Error("Telefone inválido (use código do país + DDD + número).");
    }
    cur.phoneEnc = encryptSecret(digits);
  }
  cur.updatedAt = new Date().toISOString();
  vault.whatsappBriefing = cur;
  saveVault(vault);
  return getWhatsappBriefingConfig();
}

export function markWhatsappBriefingSent(dateBrt: string, status: string): void {
  const vault = loadVault();
  const cur = vault.whatsappBriefing ?? emptyVault().whatsappBriefing!;
  cur.lastSentDateBrt = dateBrt;
  cur.lastStatus = status.slice(0, 120);
  cur.updatedAt = new Date().toISOString();
  vault.whatsappBriefing = cur;
  saveVault(vault);
}
