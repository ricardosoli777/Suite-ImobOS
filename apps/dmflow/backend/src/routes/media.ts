import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MAX_MEDIA_BYTES, prepareMedia, saveMedia, loadMedia, removeMedia } from "@dmflow/media";
import { mediaLimit } from "@dmflow/flow-core";
import { prisma } from "../lib/prisma";
import { requireRole } from "../lib/auth";

const metadata = { id: true, name: true, kind: true, contentType: true, size: true, originalSize: true, createdAt: true } as const;
let preparing = 0;
export async function mediaRoutes(app: FastifyInstance) {
  app.get("/media", async (req) => prisma.mediaAsset.findMany({ where: { workspaceId: req.workspaceId }, select: metadata, orderBy: { createdAt: "desc" }, take: 100 }));
  app.post("/media", { preHandler: requireRole("OWNER", "ADMIN"), bodyLimit: MAX_MEDIA_BYTES + 65536 }, async (req, reply) => {
    const { kind } = z.object({ kind: z.enum(["image", "audio", "video"]) }).parse(req.query);
    const limit = mediaLimit(kind);
    if (preparing >= 2) return reply.status(429).send({ error: "Aguarde os uploads em processamento e tente novamente" });
    preparing++;
    try {
      const file = await req.file({ limits: { fileSize: limit, files: 1, fields: 0 } });
      if (!file) return reply.status(400).send({ error: "Selecione um arquivo" });
      const original = await file.toBuffer();
      const prepared = await prepareMedia(original, kind);
      const id = randomUUID(); const key = `${req.workspaceId}/${id}.${prepared.extension}`;
      await saveMedia(key, prepared);
      try {
        const name = file.filename.replace(/[\r\n\x00-\x1f/\\]/g, "_").slice(0, 200) || `arquivo.${prepared.extension}`;
        return reply.status(201).send(await prisma.mediaAsset.create({ data: { id, workspaceId: req.workspaceId, name, kind, contentType: prepared.contentType, size: prepared.bytes.length, originalSize: original.length, storageKey: key }, select: metadata }));
      } catch (error) { await removeMedia(key).catch(() => {}); throw error; }
    } catch (error) {
      if ((error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") return reply.status(413).send({ error: `O limite para este tipo de mídia é ${limit / 1_000_000} MB` });
      req.log.warn({ errorType: (error as Error).name }, "Upload recusado");
      return reply.status(422).send({ error: `Não foi possível preparar a mídia. Confira o formato, o tamanho (até ${limit / 1_000_000} MB) e a configuração do armazenamento.` });
    } finally { preparing--; }
  });
  app.get("/media/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const asset = await prisma.mediaAsset.findFirst({ where: { id, workspaceId: req.workspaceId }, select: metadata });
    return asset ?? reply.status(404).send({ error: "Mídia não encontrada" });
  });
  app.get("/media/:id/content", async (req, reply) => {
    const { id } = req.params as { id: string };
    const asset = await prisma.mediaAsset.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!asset) return reply.status(404).send({ error: "Mídia não encontrada" });
    const bytes = await loadMedia(asset.storageKey);
    return reply.header("Content-Type", asset.contentType).header("Cache-Control", "private, no-store").header("X-Content-Type-Options", "nosniff").send(bytes);
  });
  app.delete("/media/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const asset = await prisma.mediaAsset.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!asset) return reply.status(404).send({ error: "Mídia não encontrada" });
    const ref = { path: ["nodes"], array_contains: [{ assetId: id }] };
    const [flows, templates, runs] = await Promise.all([
      prisma.flow.count({ where: { workspaceId: req.workspaceId, definition: ref } }),
      prisma.flowTemplate.count({ where: { workspaceId: req.workspaceId, definition: ref } }),
      prisma.flowRun.count({ where: { contact: { workspaceId: req.workspaceId }, context: { path: ["definitionSnapshot", "nodes"], array_contains: [{ assetId: id }] } } }),
    ]);
    if (flows || templates || runs) return reply.status(409).send({ error: "A mídia está vinculada a um fluxo, template ou histórico de execução" });
    await removeMedia(asset.storageKey);
    await prisma.mediaAsset.delete({ where: { id } });
    return reply.status(204).send();
  });
}
