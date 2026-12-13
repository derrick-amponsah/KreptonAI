import { PrismaClient } from "@prisma/client";

// One shared client per process for tenant-scoped (RLS-enforced) access.
export const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

export type Tx = Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">;
