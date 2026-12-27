import { createHmac, timingSafeEqual } from "node:crypto";
import { decryptCredential } from "@dmflow/db";
import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma";
import { instagramEventsQueue } from "../lib/queue";

// RF01, RNF03, RNF04 — receber e validar eventos da Meta, nunca processar
// síncrono. RF17: público (sem auth, é a própria Meta chamando) e não sabe
// ainda a qual conta/workspace um evento pertence — isso só é resolvido
// depois, no worker, a partir do `entry[].id` do payload (ver
// worker/src/index.ts). Aqui só precisa confirmar que a chamada é
// autêntica, testando contra TODAS as contas conectadas.
export async function webhookRoutes(app: FastifyInstance) {
  app.post("/webhooks/zernio/:connectionId", async (req, reply) => {
    const { connectionId } = req.params as { connectionId: string };
    const connection = await prisma.zernioConnection.findUnique({ where: { id: connectionId } });
    const rawBody = (req as any).rawBody as Buffer | undefined;
    const signature = req.headers["x-zernio-signature"] as string | undefined;
    if (!connection?.webhookSecret || !connection.instagramAccountId || !rawBody || !signature) {
      return reply.status(401).send({ error: "invalid signature" });
    }
    const expected = createHmac("sha256", decryptCredential(connection.webhookSecret)).update(rawBody).digest("hex");
    const given = Buffer.from(signature, "utf8");
    const valid = given.length === expected.length && timingSafeEqual(given, Buffer.from(expected));
    if (!valid) return reply.status(401).send({ error: "invalid signature" });

    const payload = req.body as { id?: string; event?: string; account?: { accountId?: string; id?: string } };
    if (payload.event === "webhook.test") return reply.send({ received: true });
    if (!["message.received", "comment.received", "referral.received"].includes(payload.event ?? "")) return reply.send({ received: true, ignored: true });
    if ((payload.account?.accountId ?? payload.account?.id) !== connection.accountId || !payload.id) {
      return reply.status(400).send({ error: "account mismatch" });
    }
    const dedupeKey = `zernio:${payload.id}`;
    let event = await prisma.rawEvent.findUnique({ where: { dedupeKey } });
    if (!event) {
      try {
        event = await prisma.rawEvent.create({ data: { payload: payload as any, workspaceId: connection.workspaceId, dedupeKey } });
      } catch (error) {
        if ((error as { code?: string }).code !== "P2002") throw error;
        event = await prisma.rawEvent.findUniqueOrThrow({ where: { dedupeKey } });
      }
    }
    if (!event.processed) await instagramEventsQueue.add("process-event", { eventId: event.id }, { jobId: event.id });
    return reply.send({ received: true });
  });
}
