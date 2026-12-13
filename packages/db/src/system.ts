import { PrismaClient } from "@prisma/client";

/**
 * Client for background jobs and public endpoints that act on behalf of the system
 * (webhooks, outbox relay, public enquiry/checkout). It bypasses RLS, so callers MUST
 * scope every query by the ids they were given and never expose cross-tenant data.
 */
export const systemDb = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_SYSTEM_URL ?? process.env.DATABASE_ADMIN_URL } },
});
