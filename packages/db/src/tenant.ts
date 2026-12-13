import { prisma, type Tx } from "./client";

export interface TenantContext {
  userId: string;
  workspaceId: string;
}

/**
 * Runs `fn` in a transaction with the tenant context set for row-level security.
 * Every request-scoped query must go through this function (ARC-04, DB-08).
 */
export async function withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`select set_config('app.user_id', ${ctx.userId}, true), set_config('app.workspace_id', ${ctx.workspaceId}, true)`;
    return fn(tx);
  });
}
