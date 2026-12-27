import { Readable } from "node:stream";
import { contactChannels } from "@dmflow/flow-core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireRole } from "../lib/auth";
import { flowResumeQueue } from "../lib/queue";

const contactQuery = z.object({ tag: z.string().optional(), search: z.string().max(200).optional(), accountId: z.string().optional(), from: z.string().datetime().optional(), to: z.string().datetime().optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) });
function contactWhere(workspaceId: string, query: z.infer<typeof contactQuery>) {
  return { workspaceId: workspaceId, ...(query.tag ? { tags: { has: query.tag } } : {}), ...(query.accountId ? { instagramAccountId: query.accountId } : {}), ...(query.search ? { OR: [{ name: { contains: query.search, mode: "insensitive" as const } }, { username: { contains: query.search, mode: "insensitive" as const } }] } : {}), ...(query.from || query.to ? { createdAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}) };
}

function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

// RF06, RF07 — listagem/filtro de contatos por tag, dados capturados no flow
export async function contactRoutes(app: FastifyInstance) {
  app.post("/contacts/:id/automation", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { paused } = z.object({ paused: z.boolean() }).parse(req.body);
    const contact = await prisma.contact.findFirst({ where: { id, workspaceId: req.workspaceId } });
    if (!contact) return reply.status(404).send({ error: "not found" });
    await prisma.contact.update({ where: { id }, data: { automationPaused: paused } });
    if (!paused) {
      const runs = await prisma.flowRun.findMany({ where: { contactId: id, status: "paused" } });
      for (const run of runs) await flowResumeQueue.add("resume", { flowRunId: run.id }, { jobId: `human-resume-${run.id}-${run.updatedAt.getTime()}` });
    }
    return { automationPaused: paused };
  });
  app.get("/contacts", async (req) => {
    const query = contactQuery.parse(req.query);
    return prisma.contact.findMany({
      where: contactWhere(req.workspaceId, query),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit,
      skip: (query.page - 1) * query.limit,
    });
  });

  app.get("/contacts/export", async (req, reply) => {
    const query = contactQuery.parse(req.query);
    const where = contactWhere(req.workspaceId, query);
    async function* rows() {
      yield "\uFEFF" + ["ID", "Nome", "Instagram", "IGSID", "E-mail", "Telefone", "Tags", "Conta Instagram ID", "Criado em", "Dados capturados (JSON)"].map(csvCell).join(";") + "\r\n";
      let cursor: string | undefined;
      while (true) {
        const contacts = await prisma.contact.findMany({ where, orderBy: { id: "asc" }, take: 500, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
        for (const contact of contacts) {
          const channels = contactChannels(contact.attributes);
          yield [contact.id, contact.name, contact.username, contact.igsid, channels.email, channels.phone, contact.tags.join(", "), contact.instagramAccountId, contact.createdAt.toISOString(), JSON.stringify(contact.attributes)].map(csvCell).join(";") + "\r\n";
        }
        if (contacts.length < 500) break;
        cursor = contacts[contacts.length - 1].id;
      }
    }
    return reply.header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", 'attachment; filename="contatos.csv"')
      .header("Cache-Control", "no-store").send(Readable.from(rows()));
  });

  app.get("/contacts/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const contact = await prisma.contact.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: "desc" }, take: 50 },
        flowRuns: { orderBy: { createdAt: "desc" }, include: { flow: true, trigger: true } },
      },
    });
    if (!contact || contact.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });
    contact.messages.reverse();
    return contact;
  });

  app.get("/contacts/:id/messages", async (req, reply) => {
    const { id } = req.params as { id: string };
    const query = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(req.query);
    if (!await prisma.contact.findFirst({ where: { id, workspaceId: req.workspaceId } })) return reply.status(404).send({ error: "not found" });
    const messages = await prisma.message.findMany({ where: { contactId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (query.page - 1) * query.limit, take: query.limit });
    return messages.reverse();
  });

  app.patch("/contacts/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        name: z.string().nullable().optional(),
        username: z.string().nullable().optional(),
        tags: z.array(z.string()).optional(),
      })
      .parse(req.body);

    const exists = await prisma.contact.findUnique({ where: { id } });
    if (!exists || exists.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    return prisma.contact.update({ where: { id }, data: body });
  });

  app.delete("/contacts/:id", { preHandler: requireRole("OWNER", "ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const exists = await prisma.contact.findUnique({ where: { id } });
    if (!exists || exists.workspaceId !== req.workspaceId) return reply.status(404).send({ error: "not found" });

    // sem o contato, mensagens e flow_runs associados não fazem sentido — some junto
    await prisma.$transaction([
      prisma.message.deleteMany({ where: { contactId: id } }),
      prisma.flowRun.deleteMany({ where: { contactId: id } }),
      prisma.contact.delete({ where: { id } }),
    ]);

    return reply.status(204).send();
  });
}
