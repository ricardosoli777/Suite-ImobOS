import { prisma } from './prisma';
import type { WorkspaceRole } from '@dmflow/db';

export async function changeMembership(workspaceId: string, actorId: string, id: string, role: WorkspaceRole | null) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${workspaceId}), 77819)::text`;
    const actor = await tx.workspaceMember.findFirst({ where: { workspaceId, userId: actorId, role: 'OWNER' } });
    if (!actor) return { code: 403, body: { error: 'Sem permissão para alterar membros' } };
    const member = await tx.workspaceMember.findFirst({ where: { id, workspaceId } });
    if (!member) return { code: 404, body: { error: 'Membro não encontrado' } };
    if (role === null && member.userId === actorId) return { code: 400, body: { error: 'Não é possível remover sua própria participação' } };
    if (member.role === 'OWNER' && role !== 'OWNER' && await tx.workspaceMember.count({ where: { workspaceId, role: 'OWNER' } }) <= 1) return { code: 409, body: { error: 'O workspace precisa manter pelo menos um proprietário' } };
    if (role === null) { await tx.workspaceMember.delete({ where: { id } }); return { code: 204, body: null }; }
    return { code: 200, body: await tx.workspaceMember.update({ where: { id }, data: { role } }) };
  }, { timeout: 10000, maxWait: 5000 });
}
