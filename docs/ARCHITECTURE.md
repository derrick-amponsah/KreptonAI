# Architecture summary

Full diagrams: *Krepton AI system architecture.drawio* and *Krepton AI database schema.drawio*.
Rationale: *Krepton AI system architecture rationale.pdf*.

- **Modular monolith** (`apps/api`): one deployable NestJS app; each module is a folder with its own controller and service.
- **Workers** (`apps/worker`): BullMQ queues for slow or unreliable work; loops for the outbox, reconciliation and stock holds.
- **Edge** (`apps/edge`): serves immutable releases from `/releases/{project}/v{n}/`, fails over to the replica, buffers enquiries, pauses checkout when the API is down.
- **Data**: PostgreSQL with row-level security, Redis, private object storage, a release bucket plus a replica.

## Key guarantees and where they're enforced
1. **Last working version stays live**: `release-pointer.ts` (target vs served), `outbox-relay.loop.ts` (confirm before marking live).
2. **Client separation**: `session.guard.ts`, `project-access.guard.ts`, `rls.sql`, `storage.service.ts`.
3. **No duplicate charges**: `checkout.service.ts` (one order per checkoutId), `payments.service.ts` (one live attempt), `apply-payment-event.ts` (unique event id, forward-only status).
4. **Regional outage**: `serve-release.ts`, `enquiry-buffer.ts`, `checkout-gate.ts`.
5. **No invented facts**: `prompt-builder.ts`, `claim-scanner.ts`, `record-claims.ts`, `prepublish-checks.service.ts`.
