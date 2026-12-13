# API build brief: dashboard backend

The web screens are built (see `docs/UI-BUILD-BRIEF.md`, section "New endpoints (the CONTRACT)": **that table is the spec for request and response shapes**). Your job is the server side so the contract calls work.

## Hard rules
1. **No heavy commands**: no `tsc`, `pnpm`, `npm`, `prisma`, `podman`, `docker`, tests. Check by reading carefully. The lead type-checks once at the end.
2. **Never edit any `package.json`, `pnpm-lock.yaml`, or `packages/db/prisma/schema.prisma`** (the schema is final: new tables `customers`, `enquiry_messages`, `product_images`, `product_variants`, `collections`, `product_collections`, `discounts`, `site_events`, `draft_changes`; new columns `Release.summary`, `Enquiry.subject/customerId/lastActivityAt`, `Product.costMinor/sortOrder`, `Order.customerId/discountMinor/discountCode/source`, `OrderItem.variantId/variantName`). If a column you need is missing, say so in your report and work around it.
3. Only edit files you own (listed in your task). `apps/api/src/app.module.ts` already imports empty `CustomersModule`, `DiscountsModule`, `AnalyticsModule`, `CollectionsModule`: put your controllers and providers in those module files. Do not edit `app.module.ts`.
4. No new dependencies. Zod for validation (as in existing `*.schema.ts`).
5. Follow existing patterns exactly: read `modules/orders`, `modules/catalog`, `modules/enquiries`, `common/*` first. Tenant data goes through `withTenant(ctx, tx => …)` (row-level security). Public endpoints use `systemDb` and must re-check access in code. Permissions via `@Requires("…")` with names from `packages/shared/src/permissions.ts` (reuse existing ones; if you need a new one, add it there only if your task lists that file). BigInt values leave the API as strings (`toJson` helper). Write `audit(...)` entries for mutations the way sibling services do. Errors: `Blocked`, `NotFound`, `Conflict`, `DomainError` from `@krepton/shared`.
6. Backwards compatible: existing responses keep their current fields; only add fields.
7. Row-level security is on for every new table (`rls.sql` is updated): always set `workspaceId` and `projectId` on new rows.

## Final report
Files created and changed, endpoints added (method, path, permission), anything from the contract you did not implement and why, and anything the lead must check or change elsewhere.
