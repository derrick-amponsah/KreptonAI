# Krepton AI build checklist

Every piece of work is checked against this list. Tick a box only when the item works end to end (database → API → screen) and has been verified.

**Sources of truth**
- Database: *Krepton AI database schema* (draw.io, page “Page-4”, 29 tables).
- Screens: Figma *Krepton AI UI design*, page “Krepton AI app” (14 frames) plus page “Components”.

**Legend:** `[x]` done and verified · `[~]` partly done (see note) · `[ ]` not started · `[!]` blocked by a decision or an outside service

Last updated: 12 December 2026

---

## 1. Database: 29 tables from the diagram

Prisma models live in `packages/db/prisma/schema.prisma`, and row-level security lives in `packages/db/prisma/rls.sql`. A table is ticked when its columns match the diagram, row-level security is set up, and the code reads or writes it.

### Accounts and access
- [x] `users`: first/last name, split phone (country code + number), phone and email verification dates, status, last sign-in; `email` is `citext`; `password_hash` can be null (for Google- or Apple-only accounts)
- [x] `user_identities`: a password identity is created at sign-up and kept on password reset
- [x] `sessions`: a database session per browser; the cookie holds a random token and only its HMAC is stored; tracks `remember_me`; revoked on sign-out, password change and password reset
- [x] `verification_tokens`: single-use, hashed, expiring tokens with an attempt limit; used for email verification and password reset
- [x] `terms_acceptances`: Terms and Privacy versions recorded at sign-up
- [x] `workspaces`
- [x] `workspace_members`
- [x] `project_roles`
- [x] The account tables are locked away from the request role (`krepton_app`); only the auth service, through `krepton_system`, can read them

### Sites and content
- [x] `projects`
- [x] `briefs`
- [x] `pages`
- [x] `page_sections`
- [x] `ai_suggestions`
- [x] `assets`
- [x] `content_claims`
- [x] `releases`
- [x] `site_addresses`
- [x] `domains`

### Enquiries and contact
- [x] `enquiry_forms`
- [x] `enquiries`
- [x] `contact_links`

### Store, orders and payments
- [x] `store_settings`
- [x] `products`
- [x] `orders`
- [x] `order_items`
- [x] `payment_attempts`
- [x] `payment_events`

### Platform
- [x] `outbox_events`
- [x] `audit_log`

### Differences from the diagram (kept on purpose)
These columns exist in Prisma but not in the diagram. The code relies on them, so they stay. Add them to the diagram if the team agrees:
- `briefs.facts_json` (facts the AI may use)
- `content_claims.path` (where in the section a claim sits)
- `enquiries.dedupe_key` (enquiries buffered at the edge are applied only once)
- `orders.checkout_id`, `orders.stock_held_until`, `orders.totals_json`
- `payment_attempts.checks`, `payment_attempts.next_check_at` (reconciliation schedule)
- `products.stock`
- `store_settings.checkout_paused`, `store_settings.stock_hold_minutes`

---

## 2. Account: sign up and sign in (Figma 0a, 0b)

- [x] **0a Sign up** `/sign-up`: night-sky aurora background with the Figma motion (respects reduced motion); glass card; Sign up / Sign in tabs; first and last name, email, +233 phone, password (10+ characters) with show/hide
- [x] Creating an account makes the user, password identity, terms acceptance, first workspace and owner membership in one transaction, signs the user in, and goes to **1 Welcome** (prototype link)
- [x] **0b Sign in** `/sign-in`: email and password, **Keep me signed in** (30-day cookie, otherwise a browser-session cookie lasting at most 12 hours), wrong-password message; goes to **2 Home** (prototype link) or back to the page that asked for sign-in
- [x] **Forgot password?** → `/forgot-password` → emailed link → `/reset-password` (signs out every other device). The response never reveals whether an email has an account
- [x] Email verification: link emailed at sign-up → `/verify-email`; a banner and Settings let you resend it
- [x] Sign out (workspace menu in the top bar) revokes the session
- [x] Signed-out visitors to any workspace page are sent to `/sign-in?next=…`
- [!] **Continue with Google / Apple**: the buttons are in place and say the option isn't available yet. Needs OAuth client IDs and secrets from Google and Apple, and a decision to offer it. The `user_identities` table already supports it
- [ ] Phone verification by SMS code (`verification_tokens.purpose = phone_otp`, `users.phone_verified_at`): needs an SMS provider
- [ ] Terms of Service and Privacy Policy pages: the sign-up text names them, but the documents don't exist yet
- [ ] Rate limiting of sign-in and reset requests (per IP and per email)

---

## 3. Workspace screens (Figma)

| # | Figma frame | Route | Status |
|---|---|---|---|
| — | Components: Top bar | every workspace page | [x] logo, Ctrl K search (sites, pages, help), help, notifications (unread enquiries), workspace menu with sign out |
| — | Components: Sidebar | every workspace page | [x] six destinations plus Settings, active icons from Figma, live Inbox count, setup guide card worked out from real progress |
| 1 | Welcome question | `/welcome` | [~] built and wired: Q1 → `projects.type`, then the brief. **Only Q1 is drawn in Figma**; Q2 (business name) and Q3 (what you do) were written to fit and need design sign-off. Figma motion not applied (rate limit) |
| 2 | Home with setup guide | `/` | [x] real greeting, project banner, six-step guide from saved data, “Your sites”; no-project state → `/welcome` |
| 3 | Business brief | `/sites/[projectId]/brief` | [x] all four steps (Basics, Customers, Contact, Look and feel) autosave to `briefs`; live headline preview; finish → Home. Logo and colours are not in this flow |
| 4 | Editor with walkthrough | `/sites/[projectId]/editor` | [~] built and wired (pages, sections, AI rework with apply/dismiss, claim flags, Generate draft, 4-step walkthrough); **not yet compared with Figma** (call limit reached) |
| 5 | Preview and checks | `/sites/[projectId]/preview` | [x] built from the Figma frame: phone preview, pre-publish checks with “Fix now”, address, Publish → screen 6. Figma motion not applied |
| 6 | Site is live | `/sites/[projectId]/live` | [~] tracks publishing (building → propagating → live, failed → Retry); copy, WhatsApp share, open site, “Add products”, open store; **not yet compared with Figma** (call limit reached) |
| 7 | Products (empty state) | `/products` | [x] built from the Figma frame: empty state, add / edit / remove, spreadsheet (CSV) import, Checkout setup (currency, mobile money provider reference, delivery charge). Real provider connection waits on D05 |
| 8 | Orders | `/orders` | [x] built from the Figma frame: tabs, search, filter, order drawer, fulfilment (paid orders only), CSV export. Shows the real `KR-…` reference instead of `#1046` |

### Sidebar destinations not drawn in Figma (built in the same style)
- [x] Sites `/sites`: every site with Live / Draft / Offline / Publishing / Failed and unpublished-changes badges; open, brief, preview, edit; New site → `/welcome`
- [x] Inbox `/inbox`: New / All, reading pane, mark as read (updates the sidebar count), reply by email, WhatsApp or call
- [x] Team `/team`: members (new `GET /workspaces/members`), invite by email, give or remove site roles with finance access; read-only for non-owners
- [x] Settings `/settings`: profile, email confirmation, password change, signed-in browsers, workspace
- [x] Help `/help`: searchable answers; the top-bar search falls back to it

### Not built yet
- [ ] Reviewer preview page `/review/[token]`: the API creates review links, but the web app has no page for them, so the Preview screen doesn’t offer them yet

## 4. Shopper screens on a phone (Figma)

| # | Figma frame | Route | Status |
|---|---|---|---|
| 9 | Live site (phone) | `/shop/<subdomain>` | [~] built and wired, **not yet compared with Figma** (Figma Starter plan call limit reached; no Figma assets downloaded). Live, public sites only; basket saved per site; published “buy” buttons now link here |
| 10 | Checkout (phone) | `/shop/checkout?site=<subdomain>` | [~] built and wired, **not yet compared with Figma** (Figma Starter plan call limit reached; no Figma assets downloaded). Totals come from the API (`POST public/checkout/quote`); MTN / Telecel / AT; adds a “Your name” field the API requires |
| 11 | Payment pending (phone) | `/shop/order/[orderId]` | [~] built and wired, **not yet compared with Figma** (Figma Starter plan call limit reached; no Figma assets downloaded). Checks status every 3 s; failed/expired state with retry |
| 12 | Payment confirmed (phone) | `/shop/order/[orderId]` | [~] built and wired, **not yet compared with Figma** (Figma Starter plan call limit reached; no Figma assets downloaded). Receipt; “Back to the menu” |

---

## 5. Build and run

- [x] `Dockerfile` with targets `setup`, `api`, `worker` and `web`
- [x] Runs on Podman (free and open source) with `podman-compose`; no Docker Desktop needed
- [x] MinIO (S3 storage) and PostgreSQL in containers; buckets created by `setup`
- [x] `apps/api` and `apps/worker` builds fixed (`tsconfig.build.json`; the `start` scripts point at the real output)
- [x] `rls.sql` can be re-run safely
- [ ] Full stack rebuilt and checked against this list in the browser
- [x] Test accounts for each flow: `packages/db/scripts/seed-flow.ts` (`pnpm --filter @krepton/db seed:flow`)

## 5b. Usability extras

- [x] Light, dark and system themes: account menu, Settings › Appearance, `Shift L` / `Shift D` / `Shift S`, and Ctrl K commands. Saved per browser; applied before first paint (no flash)
- [ ] Dark theme compared with a Figma dark design (there is none in the file; colours were derived from the light tokens)
- [x] Public shop and auth screens keep their own look: the shop stays light for shoppers, sign-in and sign-up stay dark as designed
- [x] Collapsible sidebar (icons only), remembered per browser; `[` toggles it
- [x] Keyboard shortcuts: `g` then a letter to jump between screens, `/` to search, `?` for the list
- [x] "Skip to content" link for keyboard and screen-reader users
- [x] Offline notice when the connection drops
- [x] Browser tab shows the screen name and the number of new enquiries

## 6. Open decisions (from the README)

- [!] D04 cloud provider and region
- [!] D05 payment provider (Paystack adapter is an example)
- [!] LLM provider for AI drafts
- [!] Edge KV API (depends on CDN)
- [!] D03 release limits
