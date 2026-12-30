import { NextResponse } from "next/server";
import { revokeCoreSessionsBySubject } from "@/lib/core-vault";
import { getCoreOidcConfig, isCoreOidcEnabled } from "@/lib/oidc";
import { getOidcDiscovery, verifyOidcJwt } from "@/lib/oidc-crypto";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isCoreOidcEnabled()) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const rawBody = await req.text().catch(() => "");
  const params = new URLSearchParams(rawBody);
  const logoutToken = (params.get("logout_token") ?? "").trim();
  if (!logoutToken) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    const cfg = getCoreOidcConfig();
    const disc = await getOidcDiscovery(cfg.issuer);
    const claims = await verifyOidcJwt(logoutToken, {
      expectedIssuer: cfg.issuer,
      expectedAudience: cfg.clientId,
      jwksUri: disc.jwks_uri,
      isLogoutToken: true,
    });
    revokeCoreSessionsBySubject(claims.iss, claims.sub);
    return NextResponse.json({ ok: true }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "invalid_logout_token" }, { status: 400 });
  }
}
