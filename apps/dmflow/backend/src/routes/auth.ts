import { limitAuthRequest } from "../lib/auth-throttle";
import { requireAuth } from "../lib/auth";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../env";
import { magicLinkEmailHtml, sendTransactionalEmail } from "../lib/email";
import { prisma } from "../lib/prisma";

const MAGIC_LINK_TTL_MS = 15 * 60_000;

const requestSchema = z.object({ email: z.string().trim().email().max(254), invitationToken: z.string().optional() });
export const registrationSchema = requestSchema.extend({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[+0-9() .-]+$/).transform(value => value.replace(/[^0-9]/g, "")).refine(value => value.length >= 10 && value.length <= 15, "Informe celular com DDD, entre 10 e 15 d\u00edgitos"),
});
const SESSION_SECONDS = 24 * 60 * 60;
const verifySchema = z.object({ token: z.string(), invitation: z.string().optional(), flow: z.enum(["login", "register"]).default("login") });

// RNF10 — sem senha: login é sempre por link de e-mail de uso único, válido
// por 15 minutos. Substitui o antigo login único email/senha (RF16).
export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/logout", { preHandler: requireAuth }, async (req, reply) => {
    await prisma.authSession.updateMany({ where: { id: (req.user as { jti: string }).jti, userId: req.userId }, data: { revokedAt: new Date() } });
    return reply.status(204).send();
  });
  app.post("/auth/magic-link", async (req) => {
    const body = requestSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();
    await limitAuthRequest(req.ip, email);
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (!user) return { status: "registration_required" };

    if (!user.emailVerifiedAt && (!user.name || !user.phone)) return { status: "registration_required" };
    await sendMagicLink(user.email, user.emailVerifiedAt ? "LOGIN" : "REGISTER", body.invitationToken);
    return { status: "sent" };
  });

  app.post("/auth/register", async (req) => {
    const body = registrationSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();
    await limitAuthRequest(req.ip, email);
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (user?.emailVerifiedAt) return { status: "already_registered" };
    // Persist the complete registration before sending authentication email.
    const registeredEmail = user?.email ?? email;
    await prisma.user.upsert({ where: { email: registeredEmail }, update: { name: body.name, phone: body.phone }, create: { email: registeredEmail, name: body.name, phone: body.phone } });

    await sendMagicLink(registeredEmail, "REGISTER", body.invitationToken);
    return { status: "sent" };
  });

  async function sendMagicLink(email: string, purpose: "LOGIN" | "REGISTER", invitationToken?: string) {
    const token = randomUUID();
    await prisma.magicLinkToken.create({
      data: { email, token, purpose, expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS) },
    });

    const params = new URLSearchParams({ token });
    if (purpose === "REGISTER") params.set("flow", "register");
    if (invitationToken) params.set("invitation", invitationToken);
    const verifyUrl = `${env.PUBLIC_APP_URL}/login/verify?${params}`;
    try { await sendTransactionalEmail(
      email,
      purpose === "REGISTER" ? "Confirme seu cadastro no DMFlow" : "Seu link de acesso ao DMFlow",
      magicLinkEmailHtml(verifyUrl, purpose === "REGISTER" ? "cadastro" : "login"),
    ); } catch (error) {
      await prisma.magicLinkToken.deleteMany({ where: { token } });
      throw Object.assign(new Error("Cadastro preservado, mas n\u00e3o foi poss\u00edvel enviar o e-mail. Tente entrar novamente em instantes."), { statusCode: 503, publicMessage: "Cadastro preservado. Falha ao enviar o e-mail; tente entrar novamente em instantes." });
    }
  }

  app.get("/auth/magic-link/verify", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const query = verifySchema.parse(req.query);

    const magicLink = await prisma.magicLinkToken.findUnique({ where: { token: query.token } });
    const purpose = query.flow === "register" ? "REGISTER" : "LOGIN";
    if (!magicLink || magicLink.purpose !== purpose || magicLink.usedAt || magicLink.expiresAt < new Date()) {
      return reply.status(400).send({ error: "Link inválido ou expirado — peça um novo login" });
    }

    const existingUser = await prisma.user.findUnique({ where: { email: magicLink.email } });
    if (!existingUser || (purpose === "REGISTER" && (!existingUser.name || !existingUser.phone))) {
      return reply.status(400).send({ error: "Conta não encontrada — faça o cadastro" });
    }

    const consumed = await prisma.magicLinkToken.updateMany({
      where: { token: query.token, usedAt: null, expiresAt: { gt: new Date() }, purpose },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) {
      return reply.status(400).send({ error: "Link inválido ou expirado — peça um novo login" });
    }

    const user = await prisma.user.update({ where: { id: existingUser.id }, data: { emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date() } });

    if (query.invitation) {
      await acceptInvitationIfValid(query.invitation, user.id, user.email);
    }

    // Primeiro login sem convite nenhum: ganha um workspace próprio, senão
    // ficaria sem lugar nenhum pra entrar.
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

    const session = await prisma.authSession.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000) } });
    const jwtToken = app.jwt.sign({ sub: user.id, email: user.email, jti: session.id, purpose: "session" }, { expiresIn: SESSION_SECONDS });
    reply.header("Cache-Control", "no-store");
    return {
      token: jwtToken,
      workspaces: memberships.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role })),
    };
  });
}

async function acceptInvitationIfValid(invitationToken: string, userId: string, userEmail: string): Promise<void> {
  const invitation = await prisma.workspaceInvitation.findUnique({ where: { token: invitationToken } });
  if (!invitation || invitation.status !== "PENDING" || invitation.expiresAt < new Date()) return;
  if (invitation.email.toLowerCase() !== userEmail.toLowerCase()) return;

  await prisma.$transaction([
    prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: invitation.workspaceId, userId } },
      update: {},
      create: { workspaceId: invitation.workspaceId, userId, role: invitation.role },
    }),
    prisma.workspaceInvitation.update({ where: { id: invitation.id }, data: { status: "ACCEPTED" } }),
  ]);
}
