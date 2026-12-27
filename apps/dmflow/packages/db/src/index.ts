import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";

let prisma: PrismaClient | undefined;
let lockPrisma: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (!prisma) prisma = new PrismaClient();
  return prisma;
}

// Locks longos usam pool separado para não consumir todas as conexões
// necessárias às consultas do motor que executa dentro da seção protegida.
export function getLockPrisma(): PrismaClient {
  if (!lockPrisma) {
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set("connection_limit", "5");
    lockPrisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  }
  return lockPrisma;
}

export * from "./settings";
export * from "./credentials";
export { createLinkAttribution, verifyLinkAttribution } from "./link-attribution";
