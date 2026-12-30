import fs from "node:fs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getValidCoreSession, type CoreSessionRecord } from "@/lib/core-vault";
import { parseCookies } from "@/lib/oidc-crypto";

export const CORE_SESSION_COOKIE = "imobos_core_session";
export const CORE_OIDC_STATE_COOKIE = "imobos_core_oidc_state";
export const CORE_SESSION_MAX_AGE_SEC = 28800; // 8 h (MP-019)
export const CORE_STATE_MAX_AGE_SEC = 300; // 5 min

function parseBool(raw: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((raw ?? "").trim().toLowerCase());
}

function readSecretFileOrEnv(fileVar: string, valVar: string): string {
  const filePath = (process.env[fileVar] ?? "").trim();
  if (filePath) {
    try {
      const text = fs.readFileSync(filePath, "utf8").trim();
      if (text) return text;
    } catch {
      /* fallback abaixo */
    }
  }
  return (process.env[valVar] ?? "").trim();
}

export function getCoreCookieSecure(): boolean {
  const raw = (process.env.COOKIE_SECURE ?? "true").trim().toLowerCase();
  return !["0", "false", "no", "off"].includes(raw);
}

export function coreCookieOptions(maxAgeSec: number) {
  // Estritamente host-only (sem atributo domain) conforme MP-019
  return {
    httpOnly: true,
    secure: getCoreCookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}

export function getCoreOidcConfig() {
  const enabled = parseBool(process.env.OIDC_ENABLED);
  const issuer = (process.env.OIDC_ISSUER ?? "").trim().replace(/\/+$/, "");
  const clientId = (process.env.OIDC_CLIENT_ID ?? "").trim();
  const clientSecret = readSecretFileOrEnv("OIDC_CLIENT_SECRET_FILE", "OIDC_CLIENT_SECRET");
  const redirectUri = (process.env.OIDC_REDIRECT_URI ?? "").trim();
  const postLogoutRedirectUri = (process.env.OIDC_POST_LOGOUT_REDIRECT_URI ?? "").trim();
  const appUrl = ((process.env.CORE_APP_URL ?? "").trim() || "https://imobos.win").replace(/\/+$/, "");
  return {
    enabled,
    issuer,
    clientId,
    clientSecret,
    redirectUri,
    postLogoutRedirectUri,
    appUrl,
  };
}

function isValidRedirectUri(uri: string): boolean {
  if (!uri || uri.includes("*")) return false;
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === "https:") return true;
    if (!getCoreCookieSecure() && parsed.protocol === "http:") return true;
    return false;
  } catch {
    return false;
  }
}

export function isCoreOidcEnabled(): boolean {
  const cfg = getCoreOidcConfig();
  if (!cfg.enabled) return false;
  if (!cfg.issuer || !cfg.clientId || !cfg.clientSecret || !cfg.redirectUri) return false;
  if (cfg.issuer.includes("*") || !isValidRedirectUri(cfg.redirectUri)) return false;
  return true;
}

export function getCoreSessionFromRequest(req: Request): CoreSessionRecord | null {
  const jar = parseCookies(req.headers.get("cookie"));
  return getValidCoreSession(jar[CORE_SESSION_COOKIE]);
}

export async function getCoreServerSession(): Promise<CoreSessionRecord | null> {
  const store = await cookies();
  return getValidCoreSession(store.get(CORE_SESSION_COOKIE)?.value);
}

export async function requireCoreServerSession(): Promise<CoreSessionRecord | null> {
  if (!isCoreOidcEnabled()) {
    return null;
  }
  const session = await getCoreServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
