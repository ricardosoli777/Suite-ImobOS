import { NextResponse } from "next/server";
import {
  consumeOidcAuthState,
  createCoreSession,
  resolveBoundCoreIdentity,
  verifyVaultCookie,
} from "@/lib/core-vault";
import {
  CORE_OIDC_STATE_COOKIE,
  CORE_SESSION_COOKIE,
  CORE_SESSION_MAX_AGE_SEC,
  coreCookieOptions,
  getCoreOidcConfig,
  isCoreOidcEnabled,
} from "@/lib/oidc";
import { getOidcDiscovery, parseCookies, verifyOidcJwt } from "@/lib/oidc-crypto";

export const dynamic = "force-dynamic";

function errorRedirect(appUrl: string, code: string): NextResponse {
  const resp = NextResponse.redirect(`${appUrl}/login?oidc_error=${encodeURIComponent(code)}`, {
    status: 302,
  });
  resp.cookies.set(CORE_OIDC_STATE_COOKIE, "", coreCookieOptions(0));
  resp.headers.set("Cache-Control", "no-store");
  return resp;
}

export async function GET(req: Request) {
  const cfg = getCoreOidcConfig();
  if (!isCoreOidcEnabled()) {
    return errorRedirect(cfg.appUrl, "disabled");
  }

  const reqUrl = new URL(req.url);
  if (reqUrl.searchParams.get("error")) {
    return errorRedirect(cfg.appUrl, "idp_denied");
  }

  const code = (reqUrl.searchParams.get("code") ?? "").trim();
  const state = (reqUrl.searchParams.get("state") ?? "").trim();
  if (!code || !state) {
    return errorRedirect(cfg.appUrl, "invalid_state");
  }

  const jar = parseCookies(req.headers.get("cookie"));
  const verifiedCookieState = verifyVaultCookie(jar[CORE_OIDC_STATE_COOKIE], "oidc-state");
  if (!verifiedCookieState || verifiedCookieState !== state) {
    return errorRedirect(cfg.appUrl, "invalid_state");
  }

  const savedState = consumeOidcAuthState(state);
  if (!savedState) {
    return errorRedirect(cfg.appUrl, "invalid_state");
  }

  try {
    const disc = await getOidcDiscovery(cfg.issuer);
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: cfg.redirectUri,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code_verifier: savedState.codeVerifier,
    });
    const tokenResp = await fetch(disc.token_endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenResp.ok) {
      return errorRedirect(cfg.appUrl, "auth_failed");
    }
    const tokenJson = (await tokenResp.json()) as { id_token?: string };
    const idToken = typeof tokenJson.id_token === "string" ? tokenJson.id_token : "";
    if (!idToken) {
      return errorRedirect(cfg.appUrl, "auth_failed");
    }

    const claims = await verifyOidcJwt(idToken, {
      expectedIssuer: cfg.issuer,
      expectedAudience: cfg.clientId,
      expectedNonce: savedState.nonce,
      jwksUri: disc.jwks_uri,
    });

    const binding = resolveBoundCoreIdentity(claims.iss, claims.sub);
    if (!binding) {
      return errorRedirect(cfg.appUrl, "account_not_linked");
    }

    const session = createCoreSession(binding);
    const resp = NextResponse.redirect(`${cfg.appUrl}/`, { status: 302 });
    resp.cookies.set(CORE_OIDC_STATE_COOKIE, "", coreCookieOptions(0));
    resp.cookies.set(CORE_SESSION_COOKIE, session.signedCookie, coreCookieOptions(CORE_SESSION_MAX_AGE_SEC));
    resp.headers.set("Cache-Control", "no-store");
    return resp;
  } catch {
    return errorRedirect(cfg.appUrl, "auth_failed");
  }
}
