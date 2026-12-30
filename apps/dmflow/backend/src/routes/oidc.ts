import { randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { env } from "../env";
import {
  generatePkcePair,
  getOidcDiscovery,
  isOidcConfigured,
  parseCookies,
  signCookieValue,
  verifyCookieValue,
  verifyOidcJwt,
} from "../lib/oidc";
import { prisma } from "../lib/prisma";
import { connection } from "../lib/queue";

const STATE_COOKIE = "dmflow_oidc_state";
const TICKET_COOKIE = "dmflow_oidc_ticket";
const TX_TTL_SECONDS = 600;
const TICKET_TTL_SECONDS = 60;
const OIDC_SESSION_SECONDS = 8 * 60 * 60; // MP-019: teto absoluto de 8h (28800s)
const BACKCHANNEL_EVENT = "http://schemas.openid.net/event/backchannel-logout";

function cookieFlags(maxAgeSeconds: number): string {
  const secure = env.PUBLIC_APP_URL.startsWith("https://") ? "; Secure" : "";
  // MP-019: host-only (sem Domain=), HttpOnly, Secure, SameSite=Lax
  return `HttpOnly; Path=/api/auth/oidc; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function appLoginRedirect(errorCode?: string): string {
  const base = env.PUBLIC_APP_URL.replace(/\/$/, "");
  return errorCode ? `${base}/login?oidc_error=${encodeURIComponent(errorCode)}` : `${base}/login`;
}

export async function oidcRoutes(app: FastifyInstance) {
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) => {
    try {
      const parsed: Record<string, string> = {};
      for (const [k, v] of new URLSearchParams(body as string).entries()) {
        parsed[k] = v;
      }
      done(null, parsed);
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  app.get("/auth/oidc/config", async () => ({
    enabled: isOidcConfigured(),
  }));

  app.get("/auth/oidc/login", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!isOidcConfigured()) {
      return reply.status(503).send({ error: "Login centralizado imobOS não configurado neste ambiente." });
    }
    const query = req.query as { invitation?: string };
    const invitation = typeof query.invitation === "string" && query.invitation.trim() ? query.invitation.trim() : undefined;

    const discovery = await getOidcDiscovery();
    const state = randomBytes(32).toString("base64url");
    const nonce = randomBytes(32).toString("base64url");
    const { codeVerifier, codeChallenge } = generatePkcePair();

    await connection.set(
      `dmflow:oidc:tx:${state}`,
      JSON.stringify({ codeVerifier, nonce, invitation }),
      "EX",
      TX_TTL_SECONDS,
    );

    const signedState = signCookieValue(state, env.JWT_SECRET);
    reply.header("Set-Cookie", `${STATE_COOKIE}=${encodeURIComponent(signedState)}; ${cookieFlags(TX_TTL_SECONDS)}`);

    const params = new URLSearchParams({
      response_type: "code",
      client_id: env.OIDC_CLIENT_ID.trim(),
      redirect_uri: env.OIDC_REDIRECT_URI.trim(),
      scope: "openid profile email",
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });

    return reply.redirect(`${discovery.authorization_endpoint}?${params.toString()}`, 302);
  });

  app.get("/auth/oidc/callback", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const clearStateCookie = `${STATE_COOKIE}=; ${cookieFlags(0)}`;
    if (!isOidcConfigured()) {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("unavailable"), 302);
    }

    const query = req.query as { code?: string; state?: string; error?: string };
    if (query.error || !query.code || !query.state) {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("cancelled"), 302);
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieState = verifyCookieValue(cookies[STATE_COOKIE], env.JWT_SECRET);
    if (!cookieState) {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("invalid_state"), 302);
    }
    const a = Buffer.from(cookieState);
    const b = Buffer.from(query.state);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("invalid_state"), 302);
    }

    const txRaw = await connection.getdel(`dmflow:oidc:tx:${cookieState}`);
    if (!txRaw) {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("expired"), 302);
    }

    let tx: { codeVerifier: string; nonce: string; invitation?: string };
    try {
      tx = JSON.parse(txRaw) as { codeVerifier: string; nonce: string; invitation?: string };
    } catch {
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("expired"), 302);
    }

    try {
      const discovery = await getOidcDiscovery();
      const tokenBody = new URLSearchParams({
        grant_type: "authorization_code",
        code: query.code,
        redirect_uri: env.OIDC_REDIRECT_URI.trim(),
        client_id: env.OIDC_CLIENT_ID.trim(),
        client_secret: env.OIDC_CLIENT_SECRET.trim(),
        code_verifier: tx.codeVerifier,
      });
      const tokenResp = await fetch(discovery.token_endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (!tokenResp.ok) {
        req.log.warn({ status: tokenResp.status }, "Falha na troca de código OIDC");
        reply.header("Set-Cookie", clearStateCookie);
        return reply.redirect(appLoginRedirect("token_exchange"), 302);
      }

      const tokenJson = (await tokenResp.json()) as { id_token?: string };
      if (!tokenJson.id_token) {
        reply.header("Set-Cookie", clearStateCookie);
        return reply.redirect(appLoginRedirect("invalid_token"), 302);
      }

      const claims = await verifyOidcJwt(tokenJson.id_token, {
        expectedIssuer: env.OIDC_ISSUER,
        expectedAudience: env.OIDC_CLIENT_ID.trim(),
        expectedNonce: tx.nonce,
        jwksUri: discovery.jwks_uri,
      });

      if (claims.email_verified !== true) {
        reply.header("Set-Cookie", clearStateCookie);
        return reply.redirect(appLoginRedirect("email_unverified"), 302);
      }

      // MP-019: vínculo canônico estrito (iss, sub); proibido auto-link por e-mail.
      const identity = await prisma.oidcIdentity.findUnique({
        where: { issuer_subject: { issuer: claims.iss.replace(/\/$/, ""), subject: claims.sub } },
        include: { user: true },
      });
      if (!identity) {
        reply.header("Set-Cookie", clearStateCookie);
        return reply.redirect(appLoginRedirect("unlinked"), 302);
      }

      const ticket = randomBytes(32).toString("base64url");
      await connection.set(
        `dmflow:oidc:ticket:${ticket}`,
        JSON.stringify({ userId: identity.userId, invitation: tx.invitation }),
        "EX",
        TICKET_TTL_SECONDS,
      );

      const signedTicket = signCookieValue(ticket, env.JWT_SECRET);
      reply.header("Set-Cookie", [
        clearStateCookie,
        `${TICKET_COOKIE}=${encodeURIComponent(signedTicket)}; ${cookieFlags(TICKET_TTL_SECONDS)}`,
      ]);
      return reply.redirect(`${env.PUBLIC_APP_URL.replace(/\/$/, "")}/login/oidc`, 302);
    } catch (err) {
      req.log.error({ errorType: (err as Error).name }, "Erro no callback OIDC");
      reply.header("Set-Cookie", clearStateCookie);
      return reply.redirect(appLoginRedirect("verification_failed"), 302);
    }
  });

  app.post("/auth/oidc/exchange", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const clearTicketCookie = `${TICKET_COOKIE}=; ${cookieFlags(0)}`;
    reply.header("Set-Cookie", clearTicketCookie);

    if (!isOidcConfigured()) {
      return reply.status(503).send({ error: "Login centralizado imobOS não configurado." });
    }

    const cookies = parseCookies(req.headers.cookie);
    const ticket = verifyCookieValue(cookies[TICKET_COOKIE], env.JWT_SECRET);
    if (!ticket) {
      return reply.status(401).send({ error: "Sessão OIDC expirada ou inválida. Entre novamente." });
    }

    const raw = await connection.getdel(`dmflow:oidc:ticket:${ticket}`);
    if (!raw) {
      return reply.status(401).send({ error: "Sessão OIDC já utilizada ou expirada. Entre novamente." });
    }

    const { userId, invitation } = JSON.parse(raw) as { userId: string; invitation?: string };
    const existingUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!existingUser) {
      return reply.status(401).send({ error: "Conta local não encontrada." });
    }

    const user = existingUser.emailVerifiedAt
      ? existingUser
      : await prisma.user.update({ where: { id: existingUser.id }, data: { emailVerifiedAt: new Date() } });

    if (invitation) {
      const inv = await prisma.workspaceInvitation.findUnique({ where: { token: invitation } });
      if (inv && inv.status === "PENDING" && inv.expiresAt >= new Date() && inv.email.toLowerCase() === user.email.toLowerCase()) {
        await prisma.$transaction([
          prisma.workspaceMember.upsert({
            where: { workspaceId_userId: { workspaceId: inv.workspaceId, userId: user.id } },
            update: {},
            create: { workspaceId: inv.workspaceId, userId: user.id, role: inv.role },
          }),
          prisma.workspaceInvitation.update({ where: { id: inv.id }, data: { status: "ACCEPTED" } }),
        ]);
      }
    }

    const hasWorkspace = await prisma.workspaceMember.findFirst({ where: { userId: user.id } });
    if (!hasWorkspace) {
      const workspace = await prisma.workspace.create({ data: { name: `Workspace de ${user.email}` } });
      await prisma.workspaceMember.create({ data: { workspaceId: workspace.id, userId: user.id, role: "OWNER" } });
    }

    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: user.id },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    });

    const session = await prisma.authSession.create({
      data: { userId: user.id, expiresAt: new Date(Date.now() + OIDC_SESSION_SECONDS * 1000) },
    });
    const jwtToken = app.jwt.sign(
      { sub: user.id, email: user.email, jti: session.id, purpose: "session" },
      { expiresIn: OIDC_SESSION_SECONDS },
    );

    return {
      token: jwtToken,
      workspaces: memberships.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role })),
    };
  });

  app.post("/auth/oidc/backchannel-logout", async (req, reply) => {
    if (!isOidcConfigured()) return reply.status(503).send({ error: "OIDC desabilitado" });
    const body = (req.body ?? {}) as { logout_token?: string };
    const logoutToken = typeof body.logout_token === "string" ? body.logout_token.trim() : "";
    if (!logoutToken) return reply.status(400).send({ error: "logout_token ausente" });

    try {
      const discovery = await getOidcDiscovery();
      const claims = await verifyOidcJwt(logoutToken, {
        expectedIssuer: env.OIDC_ISSUER,
        expectedAudience: env.OIDC_CLIENT_ID.trim(),
        jwksUri: discovery.jwks_uri,
      });
      if (claims.nonce !== undefined || !claims.events || !(BACKCHANNEL_EVENT in claims.events)) {
        return reply.status(400).send({ error: "logout_token inválido" });
      }
      const identity = await prisma.oidcIdentity.findUnique({
        where: { issuer_subject: { issuer: claims.iss.replace(/\/$/, ""), subject: claims.sub } },
      });
      if (identity) {
        await prisma.authSession.updateMany({
          where: { userId: identity.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return reply.status(200).send({ ok: true });
    } catch {
      return reply.status(400).send({ error: "logout_token rejeitado" });
    }
  });
}
