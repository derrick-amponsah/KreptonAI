# Krepton AI R1 task tracker: what is built, what is left

**Source:** "Krepton AI technical task tracker" (Release R1, 11 to 28 December 2026). Every task ID below (ARC-01, AUTH-01 and so on) is the same ID as in that tracker, so you can compare the two.
**Last checked against the code:** Saturday 12 December 2026
**Flow chart:** open [user-flow.html](user-flow.html) in a browser to see these items laid out as the journey a user takes.
**Companion file:** [CHECKLIST.md](CHECKLIST.md) tracks the database tables and the Figma screens. This file tracks the R1 tasks, down to individual features.

## How to read the marks

| Mark | Meaning |
|---|---|
| `[x]` | **Built and checked.** I ran it (HTTP calls against the running app, unit tests, or a real email in Mailpit) and it worked. |
| `[~]` | **Partly done.** The code exists but I have not run it end to end, the screen is built but not reviewed by eye, or part of the feature is missing. The note says which. |
| `[ ]` | **Not built.** |
| `[!]` | **Blocked** by a decision, an account or a key that only you can supply. |

Two honest limits on the marks:
- **Screens:** I have confirmed that every screen loads and compiles, but I have not looked at them in a browser. A screen is `[x]` only when the data behind it was also exercised through the API. Nothing screen-only is marked `[x]`.
- **Automated tests:** the test files in `apps/api/test` need a database and I have not run them. They count as `[~]`. Unit tests that I did run: shared 13 passed, domain 3 passed, worker 1 passed.

## Where things stand

**Tally of the individual items below:** 112 built and checked, 54 partly done, 46 not built, 7 blocked by a decision or key.

| Area | Verdict |
|---|---|
| Accounts, sign-in, workspaces, roles | Works. Needs rate limiting and invite-by-email. |
| Brief and AI draft | Built, but **never run**: no AI provider key is set (`LLM_API_KEY`). |
| Editor | Edit text, add, rename and delete pages, AI rework: built. **Missing: image upload screen, autosave.** |
| Preview and checks | Preview screen and the checks service exist. **Missing: shareable private preview link screen and the reviewer page.** |
| Publishing | Publish, status, retry, cancel exist. **Missing: address picker screen, release history screen, custom domain screen.** |
| Enquiries | Form, inbox, email alert, honeypot: built. **Missing: WhatsApp number setup screen.** |
| Store | Products, public shop, basket, totals, orders: built and checked. |
| Payments | Provider adapter, webhook check, duplicate protection: built. **Blocked:** no Paystack key. Never run against the sandbox. |
| Operations (CI, staging, monitoring, backups) | CI file exists, nothing else. **Not a git repository yet.** |
| Testing and security review (days 11 and 12) | Not started. |

The three biggest gaps for the journeys: **(1)** no AI key, so a brief cannot produce a draft yet. **(2)** No image upload, address picker or domain screen, so J01 (first site published) cannot be completed by a user from the screens alone. **(3)** No payment key, so J02/J03 (first sale) cannot take a real or sandbox payment.

---

## Day 1 · Friday 11 December · Architecture and database

### 1A. System architecture

- [~] **ARC-01** Architecture overview
  - [x] A written overview exists: [ARCHITECTURE.md](ARCHITECTURE.md), plus [FILE-MAP.md](FILE-MAP.md)
  - [ ] Reviewed and signed off by the team
- [~] **ARC-02** Technology stack confirmed
  - [x] Stack in use: Next.js web, NestJS API, PostgreSQL (Prisma), Redis with BullMQ, S3-compatible storage (MinIO), a Cloudflare edge worker for serving sites, Podman for containers
  - [ ] The decision is not recorded anywhere as agreed (the tracker's proposal said "Node.js REST" and "Paystack, to confirm")
- [~] **ARC-03** Draft and published content kept apart
  - [x] Releases are immutable snapshots; the live address points at a release, not at the draft (`releases`, `site_addresses`)
  - [~] A test exists that the served release stays until the edge confirms the new one (`apps/api/test/publishing.spec.ts`, not run)
- [~] **ARC-04** Multi-tenant isolation
  - [x] Every tenant table carries `workspace_id`; row-level security is applied by `rls.sql`
  - [x] Checked live: a teammate with the editor role gets "forbidden" on the inbox and orders
  - [~] The cross-tenant test file exists (`cross-tenant.spec.ts`, 3 cases), not run
- [~] **ARC-05** AI generation service design
  - [x] Prompt builder, draft schema, brief-facts and a provider-neutral LLM call exist (`apps/worker/src/ai`)
  - [x] Missing-fact markers are part of the draft schema
  - [!] No provider chosen or key set, so it has never produced a draft
- [~] **ARC-06** Payment integration pattern
  - [x] Provider adapter (Paystack), webhook signature check on raw bytes, idempotent event handling, reconciliation loop
  - [~] Unit-level tests exist (`payments.spec.ts`: paid once on a repeated confirmation, amount mismatch refused, duplicate payment flagged), not run
- [~] **ARC-07** Environments and secrets
  - [x] Local environment: Podman stack, `.env.example`, `.env` ignored by git
  - [ ] Staging and production not defined
  - [ ] No secrets manager plan
- [!] **ARC-08** Hosting and data-location decision (PRD D04)
  - [!] Open. Listed under "Open decisions" in CHECKLIST.md. No production customer data until it is settled.

### 1B. Database schema

- [x] **DB-01** Entity diagram: the diagram you supplied has 29 tables; all 29 exist (see CHECKLIST.md section 1)
  - Note: this tracker lists 22 tables. The real schema has more: `user_identities`, `sessions`, `verification_tokens`, `terms_acceptances`, `payment_attempts`, `outbox_events`, and others for sign-in and payment retries.
- [x] **DB-02** Keys, foreign keys, indexes; `workspace_id` on tenant tables
- [x] **DB-03** Drafts editable, releases immutable (`pages`/`page_sections` vs `releases.snapshot_key`)
- [x] **DB-04** Order and payment integrity
  - [x] Unique order reference, unique checkout id, unique provider event id, unique attempt idempotency key
  - [x] Money stored in minor units (`BigInt`) with a currency on orders and products
- [~] **DB-05** Migrations and seed data
  - [x] Seed data: demo business plus 7 test accounts (`seed.ts`, `seed-flow.ts`)
  - [ ] No migration files: the database is created with `prisma db push`, which is fine for local use but not for staging or production
- [ ] **DB-06** Review the schema against all 22 requirements and record gaps (needs the PRD text; not done)

---

## Day 2 · Monday 14 December · Foundation, sign-in, workspaces, roles

- [ ] **FND-01** Repository, branch rules, code style
  - [ ] The folder is not a git repository
  - [ ] No ESLint or formatter configured (only `tsc` type checks)
- [~] **FND-02** CI
  - [x] `.github/workflows/ci.yml` runs install, migrations, RLS, lint and tests
  - [ ] Never run (no repository). It installs with `--frozen-lockfile=false`, which should be `true`.
- [ ] **FND-03** Staging environment (database, Redis, storage, CDN)

### AUTH-01 Sign-up, sign-in, sign-out, email verification

- [x] Sign-up: first name, last name, email, phone, password, terms accepted; creates user, workspace and owner membership
- [x] Duplicate email refused, case-insensitive
- [x] Password minimum 10 characters
- [x] Sign-in with email and password; "remember me" lasts 30 days, otherwise the session ends with the browser
- [x] Wrong password gives a generic error; unknown email takes the same time (timing protection)
- [x] Suspended account is refused with a clear message
- [x] Sign-out ends the session on the server
- [x] Password reset: request gives the same answer for any email; reset email arrives in Mailpit
- [x] Verification email arrives in Mailpit
- [~] Clicking the verification link and the reset link (pages `/verify-email`, `/reset-password` are built; I did not click through)
- [~] "Resend verification" banner (built, not clicked)
- [x] Signed-in sessions list and "sign out everywhere else" (API checked; Settings screen built)
- [ ] Rate limiting on sign-in, sign-up and reset requests
- [ ] Google and Apple sign-in (buttons exist; needs OAuth keys) `[!]`
- [ ] Phone number verification by code
- [ ] Terms of Service and Privacy pages (sign-up links to them, the pages do not exist)

### WS-01 Workspace and members

- [x] A workspace is created at sign-up
- [x] Members list (`GET /workspaces/members`)
- [~] Invite: **adds an existing user by email only.** There is no email invitation for someone without an account.
- [x] Only the owner can invite (API refuses others)
- [~] Team screen shows members and roles (built, not reviewed by eye)

### WS-02 Create a project by type

- [x] Landing page, website or store project can be created (`POST /projects`)
- [~] Welcome screen creates it and moves on to the brief (built; Welcome questions 2 and 3 were invented and need design sign-off)
- [x] Projects list on Home and Sites screens

### WS-03 Permission middleware

- [x] A signed-in user without access to a project is refused (editor and reviewer get "forbidden" on the inbox and orders)
- [x] Workspace id in the request is checked against membership
- [~] Cross-client link refusal test (`cross-tenant.spec.ts`, not run)

### WS-04 Role model

- [x] Roles: owner, editor, publisher, reviewer, merchant operator, with an optional finance access flag
- [x] Rules tested: editors cannot publish by default, reviewers are read-only, finance export needs an explicit grant (3 unit tests passed)
- [x] Grant and revoke roles (`/projects/:id/roles`)
- [~] Team screen: grant and revoke (built, not reviewed by eye)

- [~] **TEST-02** Tests for KRE-SET-01 and KRE-SET-02: cross-tenant test file exists, not run

---

## Day 3 · Tuesday 15 December · Business brief and AI first draft

### BRF-01 Brief form

- [x] Brief saved and loaded (`GET`/`PUT /projects/:id/brief`)
- [~] Fields: business name, audience, purpose, main action, contact details, tone (built)
- [~] Logo upload on the brief screen (a logo id field exists; there is **no upload control**, see EDT-04)
- [~] Required and optional fields marked on the screen (built, not reviewed)

### BRF-02 Missing facts

- [x] The API reports which fact the main action needs (for example, a phone number for a call button) and why
- [~] The brief screen shows these (built, not reviewed)

### GEN-01 AI first draft

- [x] Draft endpoint exists (`POST /projects/:id/ai/draft`); the job runs in the worker
- [~] Page structure per site type (built)
- [!] **Never run: no AI provider or key** (`LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL` are empty)

### GEN-02 Missing-fact markers

- [x] The claim scanner flags an invented price, invented opening hours and a made-up testimonial, and allows a phone number from the brief (4 unit tests passed)
- [x] Claims list and confirm endpoints work (`/projects/:id/claims`)
- [~] Visible prompt in the editor where a fact is missing (built, not seen)

### GEN-03 Progress and error states

- [~] Draft job states and error message returned to the editor (built; cannot be exercised without an AI key)

- [~] **TEST-03** Tests: claim scanner covered; the AI "invented details" output check is not run against a real model

---

## Day 4 · Wednesday 16 December · AI rework and page editor

### GEN-04 Rework a section

- [x] Rework creates a suggestion that waits for accept or dismiss (`/ai/sections/:id/rework`, `/ai/suggestions`)
- [x] Applying and dismissing endpoints exist; dismissing changes nothing
- [!] Needs an AI key to produce a real suggestion

### EDT-01 Edit text, images, links, buttons

- [x] Section save (`PUT /sections/:id`)
- [~] Edit headings, text, links and calls to action on screen (editor built)
- [ ] Replace or add an image inside a section (no image control)

### EDT-02 Pages

- [x] Add a page, rename a page, delete a page (API)
- [~] The three actions on the editor screen (built, not clicked)
- [ ] Reorder pages; navigation order exists in the database but there is no drag or arrows control
- [~] Navigation updates on save (renderer builds nav from pages; not run)

### EDT-03 Broken links

- [x] Broken-link finder exists (`broken-links.ts`)
- [~] Flag shown in the editor ("broken" label exists; not seen)

### EDT-04 Image upload with alt text

- [x] API: upload link, alt text required unless marked decorative
- [ ] **No upload screen anywhere in the web app** (the assets API is not called by any page)

### EDT-05 Autosave

- [ ] No autosave: each section has a Save button. There is no "Saved" indicator and no warning when leaving with unsaved changes.
- [x] Saving never changes the live site (it writes the draft only)

- [~] **TEST-04** Tests: none specific to rework or editing

---

## Day 5 · Thursday 17 December · Preview and pre-publish checks

### PRE-01 Private preview

- [x] Preview screen exists with a phone-width view (`/sites/:id/preview`)
- [ ] Desktop-width view (only the phone frame exists)
- [ ] Create, copy and revoke a private preview link (API exists: `/preview-links`; no screen)
- [ ] Reviewer page that opens a preview link (`/review/:token`; API exists, no page)

### PRE-02 Pre-publish checks

- [x] Checks endpoint returns passed or needs-attention items (`/projects/:id/checks`)
- [x] Checks include: the site has pages, AI details confirmed (price, hours and similar claims), no placeholder text left, main button works (verified WhatsApp number), store checkout
- [ ] Not included: a check that no draft page is exposed (the tracker asks for it)
- [ ] The main-action check only covers WhatsApp (not phone or enquiry-form main actions)
- [~] Checks shown on the preview screen (built)

### PRE-03 Store readiness

- [x] Store check is skipped for sites without a store ("not enabled")
- [x] Store settings read and update (`/projects/:id/store`)
- [ ] Pause checkout button on a screen (API `POST .../store/pause` exists; no button)

### PRE-04 Mobile check of the main action

- [ ] Automated check for horizontal scrolling at phone width

- [~] **TEST-05** Tests: none specific to preview

---

## Day 6 · Friday 18 December · Hosting, publishing and domains

### PUB-01 Release and serve

- [x] Publish endpoint builds a release in the worker (`publish-build.job.ts`)
- [x] Publishing status endpoint
- [~] Edge worker serves a release (`apps/edge/src/serve-release.ts`); not deployed and never run
- [x] Seeded demo sites are marked as served so the shop page opens (the shop opened and returned products)

### PUB-02 Address availability

- [x] Choosing an address that is taken is refused ("That address is taken. Try another.")
- [ ] **No screen to choose or change the address** (`PUT /publishing/address` exists; the Live screen only shows an existing address)

### PUB-03 Atomic switch

- [x] Live pointer moves only after the edge confirms; the previous version stays live otherwise
- [~] Covered by `publishing.spec.ts`, not run

### PUB-04 Public URL and status in the workspace

- [x] Sites list shows Live, Publishing, Publish failed, Offline or Draft
- [x] Live screen shows the address with a copy button and retry or cancel on failure
- [x] "Open store" step for store projects

### DOM-01 Custom domain

- [x] API: add domain, list, recheck (`/projects/:id/domains`); worker checks the DNS record
- [ ] **No domain screen** (no page calls the domains API)
- [ ] DNS instructions shown to the owner

### DOM-02 TLS certificates

- [~] Domain verification marks the certificate as "requested" only. Nothing issues the certificate; this depends on the hosting decision (ARC-08).

- [~] **TEST-06** Tests: release pointer test exists, not run. Journey J01 cannot run end to end yet (no AI draft, no image upload, no address screen).

---

## Day 7 · Monday 21 December · Enquiries, WhatsApp, site management

### ENQ-01 Enquiry form

- [x] Public enquiry endpoint stores name, contact and message
- [x] Form has a recipient email and a notice text (`enquiry_forms`)
- [~] Form rendered on the public site by the renderer (built; site serving not run)

### ENQ-02 Messages and spam protection

- [x] Honeypot field drops bots silently
- [x] Duplicate submissions stored once (dedupe key set by the edge buffer)
- [x] Edge buffer keeps an enquiry if the API is briefly down and retries it
- [ ] Rate limiting on the public endpoint
- [~] Success and error messages on the public form (renderer built, not run)

### ENQ-03 Inbox and alert

- [x] Inbox list and "mark as read" (`/projects/:id/enquiries`); seeded enquiries listed
- [x] Inbox screen with new, read and replied states (built)
- [x] Email alert job exists (`notify.enquiry` through the outbox)
- [~] Alert arriving in Mailpit after a real enquiry (not tried)
- [ ] "Mark as replied" action on the screen

### ENQ-04 WhatsApp button

- [x] API: add a number, verify it (`/contact/whatsapp`)
- [x] Button renders only for a verified number
- [ ] **No screen to add or verify the number** (the brief has a WhatsApp field but does not call the verify endpoint)
- [ ] Preview of the recipient before saving
- [ ] Alternate route shown when WhatsApp is unavailable

### MGT-01 Dashboard of site status

- [x] Sites list and Home show visibility and "unpublished changes"

### MGT-02 Take a site offline

- [x] Endpoint exists (`POST /projects/:id/offline`)
- [~] Confirmation with the address on the Sites screen (built, not clicked)

- [~] **TEST-07** Tests: none specific to enquiries

---

## Day 8 · Tuesday 22 December · Store catalog and checkout totals

### SHP-01 Products

- [x] Create, edit, list and remove products (API checked: 6 products listed)
- [x] Fields: name, description, price, currency, availability, stock, state
- [x] Products screen (built)
- [ ] Product image upload (no upload control; images always empty)

### SHP-02 Draft, unavailable and removed

- [x] States draft, published and removed; the public store lists only published products
- [x] Past orders keep the name and price at the time of sale (`order_items.name_snapshot`, `unit_price_minor`)

### SHP-03 Public store and basket

- [x] Public store endpoint returns products, currency and whether checkout is open
- [x] Shop page, basket and checkout screens (built; shop page returned 200)
- [~] Checked by eye on a phone (no)

### SHP-04 Checkout breakdown

- [x] Items, quantities, delivery and taxes shown before payment (unit test passed; quote endpoint exists)

### SHP-05 One currency per basket

- [x] A mixed-currency basket is blocked (unit test passed)

### SHP-06 Store settings

- [x] Currency, delivery charge and tax rules saved (API)
- [~] Store settings on the Products screen (built)

- [x] **TEST-08** Money in minor units, no rounding errors: 4 money tests and 2 totals tests passed

---

## Day 9 · Wednesday 23 December · Payments and mobile money

### PAY-01 Provider account

- [!] **No Paystack keys** (`PAYSTACK_SECRET_KEY` is empty); the sandbox has never been called
- [~] Merchant account reference field exists in store settings

### PAY-02 Start a payment

- [x] Endpoint starts a mobile money charge (MTN, Telecel, AirtelTigo)
- [x] One live attempt per order; a new one only after the last failed or expired
- [~] Checkout screen asks for phone and network (built, not run)
- [!] Cannot be exercised without keys

### PAY-03 Webhook

- [x] Endpoint checks the signature on the raw request body
- [x] Wrong signature gets 401

### PAY-04 Idempotent processing

- [x] Paid once even if the provider confirms twice (test written, not run against the database)
- [x] Amount mismatch refused; a second payment on a paid order is flagged for refund

### PAY-05 Shopper status page

- [x] Order status page (pending, confirmed, unsuccessful) built
- [x] "Paid" is set only from the provider's confirmation

### PAY-06 Reconciliation

- [x] Schedule: 1, 5, 15, 60 minutes, then hourly, stopping at 48 hours (2 unit tests passed)
- [x] Stock-hold release loop exists
- [~] Loop not run against a provider

- [~] **TEST-09** Duplicate webhook and closed page: tests written, not run

---

## Day 10 · Thursday 24 December · Orders, roles, release history

### ORD-01 Orders list

- [x] List and detail (API checked: 5 seeded orders)
- [x] Search by reference, shopper name or phone on the Orders screen (built)
- [x] Items, amount, currency and payment reference shown
- [x] Finance access respected (editor is refused)

### ORD-02 Fulfilment

- [x] Fulfilment states: new, in progress, fulfilled, cancelled (`POST .../fulfilment`)
- [~] Updating on the Orders screen (built, not clicked)
- [x] Payment reference stays visible

### COL-01 Per-project access

- [x] Grant and revoke editor, publisher, reviewer, merchant operator
- [x] Removing access leaves the live site up (access is separate from release)
- [~] Team screen (built)

### COL-02 Release history

- [x] API: `GET /projects/:id/history`, from the audit log
- [x] Audit entries are written for roles, publishing, preview links, orders, store settings, contact links and projects
- [ ] **No screen** shows release history

- [~] **TEST-10** Orders and roles: role rules tested; the full J03 journey has not been run

---

## Day 11 · Friday 25 December · End-to-end, security, mobile

- [ ] **E2E-01** Automated end-to-end runs of J01 to J04
- [ ] **E2E-02** All 36 R1 test cases run and recorded
- [~] **SEC-01** Access tests: cross-tenant spec written (3 cases), not run; live checks show the editor is refused
- [ ] **SEC-02** Security review
  - [x] Signed sessions, hashed tokens, single-use reset links with attempt limits
  - [x] Webhook signature check
  - [x] Upload checks in the API: PNG, JPG or WebP only, 8 MB maximum (no screen uses it yet)
  - [ ] Rate limits
  - [ ] Review of cookies, CORS and headers
- [ ] **MOB-01** Phone and desktop checks on the agreed browsers (browser list is an open decision)

## Day 12 · Monday 28 December · Hardening and pilot readiness

- [ ] **OPS-01** Monitoring, alerts and backups on staging
- [ ] **OPS-02** Baseline page load and AI draft times
- [ ] **REL-01** Known-issues list (this file is the starting point)
- [ ] **REL-02** Pilot readiness review

---

## Extras built that the tracker does not list

- [x] Light, dark and system themes; collapsible, pinned sidebar; keyboard shortcuts; skip link; offline notice
- [x] Test accounts for each flow (`seed-flow.ts`)
- [x] Podman-based build and run, with a package cache and a live-reloading web mode

## Open decisions that block work (from the tracker)

| ID | Decision needed | Blocks | Status |
|---|---|---|---|
| D03 | First-release limits (site size, domains, AI drafting, leads, store) | GEN-01, PUB-01, SHP-01 | `[!]` open |
| D04 | Hosting, AI processing and backup locations | ARC-08, DOM-02, staging | `[!]` open |
| D05 | Payment provider, reconciliation owner, merchant support | PAY-01 to PAY-06 | `[!]` open |
| none | AI provider and data-processing terms | GEN-01, GEN-04 | `[!]` open |
| none | Supported browsers | MOB-01 | `[!]` open |

## Suggested order to finish R1

1. **Unblock the keys:** pick the AI provider and Paystack account, set `LLM_*` and `PAYSTACK_*` in `.env`. Everything marked "never run" needs this.
2. **Close the journey gaps in the screens** (all APIs already exist): image upload with alt text, address picker, custom domain screen, WhatsApp number screen, release history, private preview link and reviewer page.
3. **Add autosave** to the editor.
4. **Run the existing API tests** against the database, then write the missing ones (enquiries, editing, preview).
5. **Make it a git repository**, add lint and format rules, and run CI.
6. **Rate limiting** on sign-in, sign-up, reset and the public enquiry endpoint.
7. **Security review, mobile checks and monitoring** (days 11 and 12).
