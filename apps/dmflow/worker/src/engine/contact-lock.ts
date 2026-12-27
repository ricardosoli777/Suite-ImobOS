import { getLockPrisma } from "@dmflow/db";
import { AsyncLocalStorage } from "node:async_hooks";
const leases = new AsyncLocalStorage<{ valid: boolean }>();
export function assertContactLock(): void {
  if (leases.getStore()?.valid === false) throw new Error("Proteção da execução expirou; processamento interrompido");
}

// PostgreSQL mantém o lock enquanto o callback trabalha, inclusive entre
// processos worker diferentes. O fechamento da conexão libera o lock.
export async function withContactLock<T>(accountId: string, igsid: string, work: () => Promise<T>): Promise<T> {
  const lease = { valid: true };
  try { return await getLockPrisma().$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dmflow:${accountId}:${igsid}`}, 0))::text`;
    return leases.run(lease, work);
  }, { timeout: 300_000, maxWait: 10_000 }); } finally { lease.valid = false; }
}
