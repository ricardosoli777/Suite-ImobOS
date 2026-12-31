import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../env";
import { prisma } from "../lib/prisma";
import { createFlowData, layoutFlow } from "../lib/flow-service";
import { flowDefinitionSchema } from "../lib/flow-validation";

function readStatusToken(): string {
  const filePath = (env.IMOBOS_STATUS_TOKEN_FILE || "").trim();
  if (filePath) {
    try {
      const fromFile = fs.readFileSync(filePath, "utf8").trim();
      if (fromFile) return fromFile;
    } catch {
      /* fallback abaixo */
    }
  }
  return (env.IMOBOS_STATUS_TOKEN || "").trim();
}

const digest = (value: string) => createHash("sha256").update(value).digest();

const draftSchema = z.object({
  nome: z.string().trim().min(1).max(120),
  palavra_chave: z.string().trim().max(80).optional(),
  mensagem_abertura: z.string().trim().min(1).max(1500),
  pergunta_qualificacao: z.string().trim().max(600).optional(),
  campo_captura: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/).optional(),
  mensagem_final: z.string().trim().max(1500).optional(),
  link_url: z.string().trim().url().refine((u) => u.startsWith("https://"), "Use URL HTTPS.").optional(),
});

/**
 * Rota interna somente-rascunho para o assistente Mobo (imobOS Neural).
 * Cria fluxos exclusivamente com state="draft" e NUNCA cria PostTrigger nem ativa disparos.
 */
export async function imobosDraftRoutes(app: FastifyInstance) {
  app.post("/imobos/v1/flow-drafts", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const expected = readStatusToken();
    if (!expected) {
      return reply.code(503).send({ error: "status adapter not configured" });
    }
    const given = String(req.headers.authorization || "");
    if (!timingSafeEqual(digest(given), digest(`Bearer ${expected}`))) {
      return reply.code(401).send({ error: "unauthorized" });
    }

    const body = draftSchema.parse(req.body ?? {});
    const nodes: Array<Record<string, any>> = [];
    const hasCapture = Boolean(body.pergunta_qualificacao);
    const hasFinal = Boolean(body.mensagem_final || body.link_url);

    nodes.push({
      id: "n1",
      type: "message",
      label: "Abertura",
      text: body.mensagem_abertura,
      next: hasCapture ? "n2" : hasFinal ? "n3" : "n_end",
    });

    if (hasCapture) {
      nodes.push({
        id: "n2",
        type: "capture",
        label: "Qualificação",
        prompt: body.pergunta_qualificacao,
        field: body.campo_captura || "interesse",
        validation: "text",
        next: hasFinal ? "n3" : "n_end",
      });
    }

    if (hasFinal) {
      if (body.link_url) {
        nodes.push({
          id: "n3",
          type: "buttons",
          label: "Encaminhamento",
          text: body.mensagem_final || "Acesse os detalhes pelo link abaixo:",
          options: [{ label: "Ver detalhes", url: body.link_url }],
          next: "n_end",
        });
      } else {
        nodes.push({
          id: "n3",
          type: "message",
          label: "Encerramento",
          text: body.mensagem_final,
          next: "n_end",
        });
      }
    }

    nodes.push({ id: "n_end", type: "end", label: "Fim" });

    const definition = layoutFlow(flowDefinitionSchema.parse({ start: "n1", nodes }));
    const workspace = await prisma.workspace.findFirst({ orderBy: { createdAt: "asc" } });
    if (!workspace) {
      return reply.code(404).send({ error: "Nenhum workspace encontrado no DMFlow." });
    }

    const flow = await prisma.flow.create({
      data: createFlowData(workspace.id, body.nome, definition, "draft", {
        source: "mobo",
        suggestedKeyword: body.palavra_chave || null,
      }),
      select: { id: true, name: true, state: true },
    });

    return reply.code(201).send({
      ok: true,
      id: flow.id,
      name: flow.name,
      state: flow.state,
      suggestedKeyword: body.palavra_chave || null,
      requiresHumanReview: true,
      url: "https://dmflow.imobos.win/flows",
    });
  });
}
