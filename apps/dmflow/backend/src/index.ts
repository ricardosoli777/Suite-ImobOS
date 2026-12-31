import { safeRequestLog } from "./lib/safe-logging";
import { externalAutomationRoutes, integrationKeyRoutes } from "./routes/external-automations";
import cors from "@fastify/cors";
import { corsOptions } from "./lib/cors-options";
import multipart from "@fastify/multipart";
import jwt from "@fastify/jwt";
import { assertCredentialsEncryptionKey, encryptStoredInstagramCredentials } from "@dmflow/db";
import Fastify from "fastify";
import { ZodError } from "zod";
import { MAX_MEDIA_BYTES } from "@dmflow/flow-core";
import { env } from "./env";
import { requireAuth } from "./lib/auth";
import { activatePendingZernioWebhooks } from "./lib/zernio-webhook";
import { authRoutes } from "./routes/auth";
import { oidcRoutes } from "./routes/oidc";
import { contactRoutes } from "./routes/contacts";
import { flowRoutes } from "./routes/flows";
import { instagramAccountRoutes } from "./routes/instagram-accounts";
import { instagramMediaRoutes } from "./routes/instagram-media";
import { linkRedirectRoutes } from "./routes/link-redirect";
import { messageRoutes } from "./routes/messages";
import { metricsRoutes } from "./routes/metrics";
import { trackedLinkRoutes } from "./routes/tracked-links";
import { triggerRoutes } from "./routes/triggers";
import { webhookRoutes } from "./routes/webhooks";
import { workspaceRoutes } from "./routes/workspace";
import { zernioRoutes } from "./routes/zernio";
import { webhookCredentialRoutes } from "./routes/webhook-credentials";
import { mediaRoutes } from "./routes/media";
import { flowGenerationRoutes } from "./routes/flow-generation";
import { imobosDraftRoutes } from "./routes/imobos-drafts";

const app = Fastify({ trustProxy: env.TRUSTED_PROXY_CIDRS ? env.TRUSTED_PROXY_CIDRS.split(',').map(value => value.trim()).filter(Boolean) : false, logger: { serializers: { req: safeRequestLog }, redact: ['req.headers.authorization', 'req.headers["x-flow-ai-key"]'] } });
app.setErrorHandler((error, req, reply) => {
  if ((error as { statusCode?: number }).statusCode === 429) reply.header("Retry-After", "60");
  if (error instanceof ZodError) return reply.status(422).send({ error: error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ") });
  const failure = error as { name?: string; statusCode?: number; message?: string; publicMessage?: string };
  req.log.error({ errorType: failure.name }, "Solicitação não concluída");
  return reply.status(failure.statusCode ?? 500).send({ error: failure.publicMessage ?? (failure.statusCode && failure.statusCode < 500 ? failure.message : "Não foi possível concluir a solicitação.") });
});

// Corpo bruto para validar a assinatura HMAC dos eventos do Zernio.
app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
  (req as any).rawBody = body;
  try {
    done(null, body.length ? JSON.parse(body.toString()) : {});
  } catch (err) {
    done(err as Error, undefined);
  }
});

async function bootstrap() {
  assertCredentialsEncryptionKey();
  const encryptedAccounts = await encryptStoredInstagramCredentials();
  if (encryptedAccounts) app.log.info({ encryptedAccounts }, "Credenciais Meta legadas cifradas");

  await app.register(cors, corsOptions);
  await app.register(jwt, { secret: env.JWT_SECRET });
  app.addHook("onSend", async (_req, reply, payload) => { reply.header("Referrer-Policy", "no-referrer"); return payload; });
  await app.register(multipart, { limits: { fileSize: MAX_MEDIA_BYTES, files: 1 } });

  app.get("/health", async () => ({ status: "ok" }));

  // Público — sem JWT nem workspace: é a Meta chamando (webhooks), o link
  // que sai numa DM (redirect), ou o próprio login (auth).
  await app.register(externalAutomationRoutes);
  await app.register(webhookRoutes);
  await app.register(authRoutes);
  await app.register(oidcRoutes);
  await app.register(linkRedirectRoutes);
  await app.register(zernioRoutes);
  await app.register(imobosDraftRoutes);

  // RF16/RNF10 — tudo daqui pra baixo exige JWT válido + membership no
  // workspace informado em X-Workspace-Id (achado: antes desta wave NENHUMA
  // rota validava o token — ver backend/src/lib/auth.ts).
  await app.register(async (protectedApp) => {
    protectedApp.addHook("preHandler", requireAuth);

    await protectedApp.register(integrationKeyRoutes);
    await protectedApp.register(workspaceRoutes);
    await protectedApp.register(triggerRoutes);
    await protectedApp.register(flowRoutes);
    await protectedApp.register(contactRoutes);
    await protectedApp.register(messageRoutes);
    await protectedApp.register(metricsRoutes);
    await protectedApp.register(instagramAccountRoutes);
    await protectedApp.register(instagramMediaRoutes);
    await protectedApp.register(trackedLinkRoutes);
    await protectedApp.register(webhookCredentialRoutes);
    await protectedApp.register(mediaRoutes);
    await protectedApp.register(flowGenerationRoutes);
  });

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  void activatePendingZernioWebhooks();
}

bootstrap().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
