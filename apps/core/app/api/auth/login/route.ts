import { NextResponse } from "next/server";
import { createOidcAuthState, signVaultCookie } from "@/lib/core-vault";
import {
  CORE_OIDC_STATE_COOKIE,
  CORE_STATE_MAX_AGE_SEC,
  coreCookieOptions,
  getCoreOidcConfig,
  isCoreOidcEnabled,
} from "@/lib/oidc";
import { generatePkcePair, getOidcDiscovery } from "@/lib/oidc-crypto";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getCoreOidcConfig();
  if (!isCoreOidcEnabled()) {
    return NextResponse.redirect(`${cfg.appUrl}/login?oidc_error=disabled`, { status: 302 });
  }
  try {
    const disc = await getOidcDiscovery(cfg.issuer);
    const { state, nonce, codeVerifier } = createOidcAuthState();
    const { codeChallenge } = generatePkcePair(codeVerifier);
    const authUrl = new URL(disc.authorization_endpoint);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", cfg.clientId);
    authUrl.searchParams.set("redirect_uri", cfg.redirectUri);
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("nonce", nonce);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");

    const signedState = signVaultCookie(state, "oidc-state");
    const resp = NextResponse.redirect(authUrl.toString(), { status: 302 });
    resp.cookies.set(CORE_OIDC_STATE_COOKIE, signedState, coreCookieOptions(CORE_STATE_MAX_AGE_SEC));
    resp.headers.set("Cache-Control", "no-store");
    return resp;
  } catch {
    return NextResponse.redirect(`${cfg.appUrl}/login?oidc_error=idp_unavailable`, { status: 302 });
  }
}
