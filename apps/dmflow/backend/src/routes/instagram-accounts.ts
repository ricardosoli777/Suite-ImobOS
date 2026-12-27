import { listInstagramAccounts } from "@dmflow/db";
import type { FastifyInstance } from "fastify";
import { requireRole } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { removeZernioWebhook } from "../lib/zernio-webhook";
import { checkZernioAccountStatus } from "../lib/zernio-status";

// RF17 — várias contas Instagram por workspace (antes: uma linha global
// `Setting("instagram_connection")` só). Painel de conexão com status real
// (não só "token configurado"), por conta.
export async function instagramAccountRoutes(app: FastifyInstance) {
  app.get("/instagram-accounts", async (req) => {
    const accounts = await listInstagramAccounts(req.workspaceId);
    const withStatus = await Promise.all(
      accounts.map(async (a) => {
        const connection = await prisma.zernioConnection.findFirst({ where: { instagramAccountId: a.id, workspaceId: req.workspaceId } });
        return {
          id: a.id,
          igUsername: a.igUsername,
          checkedAt: new Date().toISOString(),
          ...(connection
            ? { ...(await checkZernioAccountStatus(connection)), connectionMethod: "zernio", zernioKeySlot: connection.keySlot }
            : { connected: false, connectionMethod: "legacy", username: a.igUsername, error: "Conecte esta conta pelo Zernio para usar as automações" }),
        };
      }),
    );
    return withStatus;
  });

  app.delete(
    "/instagram-accounts/:id",
    { preHandler: requireRole("OWNER", "ADMIN") },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const existing = await prisma.instagramAccount.findUnique({ where: { id } });
      if (!existing || existing.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

      const connection = await prisma.zernioConnection.findUnique({ where: { instagramAccountId: id } });
      if (connection) {
        try { await removeZernioWebhook(connection.id); }
        catch (error) { return reply.status(502).send({ error: `Conta não removida: ${(error as Error).message}` }); }
      }
      await prisma.$transaction([
        prisma.zernioConnection.deleteMany({ where: { workspaceId: req.workspaceId, instagramAccountId: id } }),
        prisma.instagramAccount.delete({ where: { id } }),
      ]);
      return reply.status(204).send();
    },
  );
}
