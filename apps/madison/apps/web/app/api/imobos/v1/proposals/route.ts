import fs from 'node:fs';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { newDatabaseId } from '@madison/core/api/database-id';
import { activeWorkspaceId, createChatSession, sendChatMessage } from '@madison/core/madison';

import { afterAnswer } from '@/libs/api/after-answer';
import { requireBearerSecret } from '@/libs/api/bearer';
import { NO_STORE, readJsonBody, withServiceErrors, zodToApiError } from '@/libs/api/route';

function readStatusToken(): string {
  const filePath = (process.env.IMOBOS_STATUS_TOKEN_FILE ?? '').trim();
  if (filePath) {
    try {
      const fromFile = fs.readFileSync(filePath, 'utf8').trim();
      if (fromFile) return fromFile;
    } catch {
      /* fallback abaixo */
    }
  }
  return (process.env.IMOBOS_STATUS_TOKEN ?? '').trim();
}

const proposalBodySchema = z.object({
  titulo: z.string().trim().min(1).max(160),
  justificativa: z.string().trim().min(1).max(1200),
  acao_sugerida: z.string().trim().min(1).max(600),
  conta_ou_campanha: z.string().trim().max(200).optional(),
  prioridade: z.enum(['alta', 'media', 'baixa']).optional().default('media'),
});

/**
 * Rota interna do imobOS Neural (Mobo) para criar uma proposta de ação em fila de aprovação humana.
 * Cria um chat com permissionMode='default' e instrui explicitamente o Madison a NÃO alterar campanhas sem aprovação humana.
 */
export const POST = withServiceErrors('imobos/v1/proposals', async (request: Request) => {
  const token = readStatusToken();
  if (!token) {
    return NextResponse.json({ error: 'status adapter not configured' }, { status: 503, headers: NO_STORE });
  }
  requireBearerSecret(request, token);

  const raw = await readJsonBody(request);
  const parsed = proposalBodySchema.safeParse(raw);
  if (!parsed.success) throw zodToApiError(parsed.error, { input: raw });

  const { titulo, justificativa, acao_sugerida, conta_ou_campanha, prioridade } = parsed.data;
  const workspaceId = activeWorkspaceId();
  const title = `[Proposta Mobo] ${titulo}`.slice(0, 200);
  const session = await createChatSession({
    workspaceId,
    userEmail: 'mobo@imobos.win',
    permissionMode: 'default',
    title,
  });

  const promptText = [
    'PROPOSTA ENVIADA PELO MOBO — APROVAÇÃO HUMANA OBRIGATÓRIA.',
    'NÃO aplique nenhuma mudança automaticamente em campanhas, orçamentos ou regras.',
    `Prioridade: ${prioridade.toUpperCase()}`,
    conta_ou_campanha ? `Conta/Campanha indicada: ${conta_ou_campanha}` : '',
    `Ação sugerida: ${acao_sugerida}`,
    `Justificativa: ${justificativa}`,
    '',
    'Audite os dados atuais correspondentes e apresente o card de aprovação humana (Permitir/Negar) para decisão do Ricardo.',
  ].filter(Boolean).join('\n');

  await sendChatMessage({
    workspaceId,
    sessionId: session.id,
    messageId: newDatabaseId(),
    text: promptText,
    images: [],
    userEmail: 'mobo@imobos.win',
    later: afterAnswer,
  });

  return NextResponse.json(
    {
      ok: true,
      sessionId: session.id,
      title: session.title,
      requiresHumanApproval: true,
      url: `https://ads.imobos.win/chat/${session.id}`,
    },
    { status: 201, headers: NO_STORE },
  );
});
