/**
 * Ações cross-module autenticadas via Bearer IMOBOS_STATUS_TOKEN para o assistente Mobo.
 * Compatível com Node 24 type-stripping (sem imports com alias @/, sem enums).
 */
import fs from "node:fs";

function readStatusToken(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): string {
  const filePath = (env.IMOBOS_STATUS_TOKEN_FILE ?? "").trim();
  if (filePath) {
    try {
      const fromFile = fs.readFileSync(filePath, "utf8").trim();
      if (fromFile) return fromFile;
    } catch {
      /* fallback abaixo */
    }
  }
  return (env.IMOBOS_STATUS_TOKEN ?? "").trim();
}

export interface MoboActionOptions {
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
  readonly rootDomain?: string;
  readonly timeoutMs?: number;
}

function normalizeRootDomain(raw: string | undefined): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return cleaned || "imobos.win";
}

function moduleBaseUrl(subdomain: string, rootDomain: string): string {
  const scheme = rootDomain.endsWith(".local") || rootDomain.startsWith("localhost") ? "http" : "https";
  return `${scheme}://${subdomain}.${rootDomain}`;
}

async function callModuleJson(
  method: "GET" | "POST",
  url: string,
  body: Record<string, unknown> | undefined,
  options: MoboActionOptions = {},
  defaultTimeoutMs = 15_000
): Promise<{ ok: boolean; status: number; data?: Record<string, unknown>; error?: string }> {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const token = readStatusToken(env);
  if (!token) {
    return { ok: false, status: 503, error: "Token interno IMOBOS_STATUS_TOKEN não configurado." };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
  try {
    const res = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const parsed = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errMsg = String(parsed.erro ?? parsed.error ?? parsed.motivo ?? `HTTP ${res.status}`);
      return { ok: false, status: res.status, error: errMsg.slice(0, 260), data: parsed };
    }
    return { ok: true, status: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 504,
      error: err instanceof Error ? err.message.slice(0, 180) : "Falha de comunicação com o módulo.",
    };
  }
}

export async function createStudioCreative(body: Record<string, unknown>, options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("studio", root)}/imobos/v1/mobo/criar-criativo`, body, options, 45_000);
}

export async function manageStudioRadar(body: Record<string, unknown>, options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("studio", root)}/imobos/v1/mobo/radar`, body, options, 45_000);
}

export async function manageStudioPublish(body: Record<string, unknown>, options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("studio", root)}/imobos/v1/mobo/publicar`, body, options, 30_000);
}

export async function createDmflowFlowDraft(body: Record<string, unknown>, options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("dmflow", root)}/imobos/v1/flow-drafts`, body, options, 12_000);
}

export async function createMadisonProposal(body: Record<string, unknown>, options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("ads", root)}/api/imobos/v1/proposals`, body, options, 15_000);
}

export async function listKleadWhatsappInstances(options: MoboActionOptions = {}) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("GET", `${moduleBaseUrl("crm", root)}/imobos/v1/whatsapp-instances`, undefined, options, 8_000);
}

export async function sendOwnerWhatsappNotification(
  body: { phone: string; text: string; instance_id?: string },
  options: MoboActionOptions = {}
) {
  const env = options.env ?? (typeof process !== "undefined" ? process.env : {});
  const root = normalizeRootDomain(options.rootDomain ?? env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN);
  return callModuleJson("POST", `${moduleBaseUrl("crm", root)}/imobos/v1/owner-notification`, body, options, 15_000);
}
