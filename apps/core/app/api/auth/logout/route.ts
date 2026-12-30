import { NextResponse } from "next/server";
import { revokeCoreSession } from "@/lib/core-vault";
import { CORE_SESSION_COOKIE, coreCookieOptions } from "@/lib/oidc";
import { parseCookies } from "@/lib/oidc-crypto";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const jar = parseCookies(req.headers.get("cookie"));
  try {
    revokeCoreSession(jar[CORE_SESSION_COOKIE]);
  } catch {
    /* cofre indisponível não impede limpar cookie */
  }
  const resp = NextResponse.json({ ok: true }, { status: 200, headers: { "Cache-Control": "no-store" } });
  resp.cookies.set(CORE_SESSION_COOKIE, "", coreCookieOptions(0));
  return resp;
}
