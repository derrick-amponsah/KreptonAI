# Krepton AI

AI-assisted websites, hosting and simple stores for businesses in Ghana and Africa.
This repository implements Release 1 of the PRD (Version 1, 8 December 2026), following
*Krepton AI system architecture* (v1.1), *Krepton AI database schema* (25 tables) and the
Figma file *Krepton AI UI design*.

## Layout

| Folder | What it is |
|---|---|
| `packages/db` | Prisma schema (25 tables), row-level security (`prisma/rls.sql`), tenant-scoped client |
| `packages/shared` | Pure logic shared everywhere: money, permissions, claim scanner, checkout totals |
| `packages/domain` | Business rules used by API and workers: outbox, release pointers, claims, payments |
| `apps/api` | NestJS modular monolith. One folder per module, one file per job |
| `apps/worker` | BullMQ workers and loops: AI drafts, publishing, outbox relay, domains, webhooks, alerts, reconciliation |
| `apps/edge` | CDN edge router: serves releases with failover, buffers enquiries, gates checkout |
| `apps/web` | Next.js workspace and shopper screens, styled from the Figma tokens |

Every file does one thing and is named after it, so a bug traces to one place.
`docs/FILE-MAP.md` maps each tracker task and PRD requirement to its files.

## Run it locally

```bash
cp .env.example .env            # fill in secrets
docker compose up -d            # PostgreSQL, Redis, MinIO, Mailpit
pnpm install
pnpm --filter @krepton/db generate
pnpm db:migrate && pnpm db:rls  # schema (as admin), then roles and row-level security
# For versioned migrations during development: pnpm --filter @krepton/db migrate:dev
pnpm db:seed                    # demo workspace "Ama’s Kitchen"
pnpm dev                        # api :4000, web :3000, worker
```

## Tests

```bash
pnpm --filter @krepton/shared test   # money, totals, permissions, claim scanner (no database)
pnpm --filter @krepton/domain test   # reconciliation schedule, outbox back-off
pnpm --filter @krepton/worker test   # published-site rendering and escaping
pnpm --filter @krepton/api test      # integration: cross-client access, payments, publishing (needs PostgreSQL)
```

## Decisions still open

These are stubs or configuration until decided (see the tracker):

- **D04** cloud provider and region for primary and recovery (`S3_*`, `PRIMARY_ORIGIN`, `REPLICA_ORIGIN`).
- **D05** payment provider. `packages/domain/src/payments/paystack-adapter.ts` is an example adapter;
  confirm endpoints, idempotency-key support, webhook retries and refunds before production.
- **LLM provider** (`apps/worker/src/ai/llm-client.ts`).
- **Edge KV API** (`apps/worker/src/edge/edge-kv-client.ts`) depends on the chosen CDN.
- **D03** release limits (site size, AI drafting, catalog).

## Security notes

- Request-scoped queries go through `withTenant()`, which sets the row-level-security context.
- `systemDb` bypasses RLS and is used only by workers and public endpoints, always scoped by ids.
- Webhook signatures are checked on the raw body; events are applied once by unique event id.
- Never commit `.env`.
