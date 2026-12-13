# Where each task lives

Tracker task IDs and PRD requirements mapped to files. One responsibility per file.

## Day 1: architecture and schema
| Task | Files |
|---|---|
| ARC-01..10 | `docs/ARCHITECTURE.md` (diagrams in the drawio files), `docker-compose.yml`, `.env.example` |
| DB-01..07 | `packages/db/prisma/schema.prisma` |
| DB-08 RLS | `packages/db/prisma/rls.sql`, `packages/db/src/tenant.ts`, `packages/db/scripts/apply-rls.ts` |

## Day 2: sign-in, workspaces, roles
| Task | Files |
|---|---|
| AUTH-01 | `apps/api/src/modules/identity/*`, `apps/api/src/common/password.ts`, `signing.ts` |
| WS-01 | `apps/api/src/modules/workspaces/*` |
| WS-02 (KRE-SET-01) | `apps/api/src/modules/projects/projects.service.ts` |
| WS-03 (KRE-SET-02) | `apps/api/src/common/session.guard.ts`, `project-access.guard.ts`, `rls.sql` |
| WS-04 | `packages/shared/src/roles.ts`, `permissions.ts` |
| WS-05 | `apps/api/src/modules/assets/storage.service.ts`, `assets.service.ts` |

## Day 3-4: brief, AI and editor
| Task | Files |
|---|---|
| BRF-01/02 | `apps/api/src/modules/briefs/*` (`missing-facts.ts`) |
| GEN-01/02/03 | `apps/api/src/modules/ai/*`, `apps/worker/src/jobs/ai-generation.job.ts`, `apps/worker/src/ai/*` |
| GEN-04 (KRE-GEN-02) | `ai.service.ts` (requestRework, apply, dismiss) |
| GEN-05 claim scanner | `packages/shared/src/claims/*`, `packages/domain/src/claims/record-claims.ts` |
| EDT-01..05 | `apps/api/src/modules/content/*`, `apps/api/src/modules/assets/*` |
| EDT-06 | `apps/api/src/modules/claims/*`, `content/sections.service.ts` |

## Day 5-6: preview and publishing
| Task | Files |
|---|---|
| PRE-01..05 | `apps/api/src/modules/preview/prepublish-checks.service.ts` |
| PRE-06 | `apps/api/src/modules/preview/preview-links.service.ts` |
| PUB-01..04 | `apps/api/src/modules/publishing/*`, `apps/worker/src/jobs/publish-build.job.ts`, `apps/worker/src/render/*` |
| PUB-03/05 pointers + outbox | `packages/domain/src/publishing/release-pointer.ts`, `outbox/outbox.ts`, `apps/worker/src/loops/outbox-relay.loop.ts` |
| PUB-06 replica + failover | `apps/worker/src/storage.ts`, `apps/edge/src/serve-release.ts` |
| DOM-01/02 | `apps/api/src/modules/domains/*`, `apps/worker/src/jobs/domain-verify.job.ts` |

## Day 7: enquiries and management
| Task | Files |
|---|---|
| ENQ-01..03 | `apps/api/src/modules/enquiries/*`, `apps/worker/src/jobs/notification.job.ts` |
| ENQ-04 (KRE-ENQ-02) | `apps/api/src/modules/contact/*` |
| ENQ-05 edge buffer | `apps/edge/src/enquiry-buffer.ts` |
| MGT-01/02 | `apps/api/src/modules/projects/projects.service.ts` |

## Day 8-10: store, payments, orders
| Task | Files |
|---|---|
| SHP-01..06 | `apps/api/src/modules/catalog/*`, `packages/shared/src/checkout/totals.ts`, `money.ts` |
| SHP-07 | `apps/api/src/modules/checkout/checkout.service.ts`, `apps/edge/src/checkout-gate.ts` |
| PAY-01..03 | `packages/domain/src/payments/provider-port.ts`, `paystack-adapter.ts`, `apps/api/src/modules/payments/*` |
| PAY-04/08 | `packages/domain/src/payments/apply-payment-event.ts`, `apps/worker/src/jobs/webhook.job.ts` |
| PAY-05 | `apps/web/app/shop/order/[orderId]/page.tsx` |
| PAY-06 | `apps/worker/src/loops/reconciliation.loop.ts`, `packages/domain/src/payments/attempt-schedule.ts` |
| PAY-07 | `apps/api/src/modules/payments/payments.service.ts` |
| Stock holds | `apps/worker/src/loops/stock-release.loop.ts` |
| ORD-01/02 | `apps/api/src/modules/orders/*` |
| COL-01/02 | `apps/api/src/modules/roles/*`, `apps/api/src/modules/audit/*`, `packages/domain/src/audit/audit.ts` |

## Day 11-12: testing and readiness
| Task | Files |
|---|---|
| SEC-01/03 | `apps/api/test/cross-tenant.spec.ts` |
| FAIL-01 | `apps/api/test/payments.spec.ts`, `apps/api/test/publishing.spec.ts` |
| Unit tests | `packages/*/test/*`, `apps/worker/test/*` |
| CI | `.github/workflows/ci.yml` |

## UI (Figma "Krepton AI UI design")
| Screen | File |
|---|---|
| Tokens | `apps/web/app/globals.css` |
| Components | `apps/web/components/*` (Button, Badge, Field, Sidebar, TopBar, SetupGuide, CoachMark, Modal, ProgressBar) |
| 1 Welcome | `apps/web/app/welcome/page.tsx` |
| 2 Home + setup guide | `apps/web/app/page.tsx` |
| 3 Brief | `apps/web/app/sites/[projectId]/brief/page.tsx` |
| 4 Editor + walkthrough | `apps/web/app/sites/[projectId]/editor/page.tsx` |
| 5-6 Preview, publish, live | `apps/web/app/sites/[projectId]/preview/page.tsx` |
| 7 Products | `apps/web/app/products/page.tsx` |
| 8 Orders | `apps/web/app/orders/page.tsx` |
| 10 Checkout | `apps/web/app/shop/checkout/page.tsx` |
| 11-12 Payment status | `apps/web/app/shop/order/[orderId]/page.tsx` |
