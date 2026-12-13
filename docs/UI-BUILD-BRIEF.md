# UI build brief: dashboard screens

Shared rules for everyone building screens in `apps/web`. The product name stays **Krepton AI**. The look is a warm sand canvas, deep plum brand and gold accent. The typeface stays **Inter**.

## Hard rules

1. **Do not run heavy commands.** No `tsc`, `next`, `pnpm`, `npm`, `podman`, `docker` or tests. The PC is short on memory. Check your work by reading carefully. Light `grep` and file reads are fine. The lead runs one type check at the end.
2. **Never edit any `package.json` or `pnpm-lock.yaml`, and add no packages.** Charts are hand-drawn inline SVG.
3. **Only edit files you own** (listed in your task). You may create new files inside your own folders. Do not edit `app/globals.css`, `components/Sidebar.tsx`, `components/TopBar.tsx`, `components/AppShell.tsx`, `lib/workspace.tsx`, `lib/currency.ts`, or anything under `apps/api`, `apps/worker` or `packages`. If you need a change there, say so in your final report.
4. Style with **CSS modules** next to the page plus the tokens in `app/globals.css`. Never hard-code colours. Use `var(--brand)`, `var(--accent)`, `var(--text)`, `var(--text-secondary)`, `var(--bg-surface)`, `var(--bg-canvas)`, `var(--border)`, `var(--success-*)`, `var(--warning-*)`, `var(--critical-*)`, `var(--info-*)`. This is what makes light and dark mode work.
5. Every screen works in **light and dark**, at **390px wide** (grids collapse to one column) and with the keyboard (visible focus, labels on icon buttons, `role`/`aria-*` where needed).
6. No fake data. Show real data from the API, or a friendly empty state. No "Sitewell" or "Juniper Studio" text.

## Building blocks that already exist

- `components/AppShell.tsx`: wrap each workspace screen: `<AppShell active="Customers" width={1100}>…</AppShell>`. Valid `active` values: Home, Orders, Products, Customers, Messages, Analytics, Design, Domain, Sites, Team, Settings, Help.
- `components/Button.tsx`, `Badge.tsx`, `Field.tsx`, `Modal.tsx`, `ProgressBar.tsx`, `app/_commerce/Dialog.tsx` + `ui.module.css`, `app/_commerce/csv.ts`.
- `lib/api.ts`: `api<T>(path, { method, body })` (JSON, cookie session, workspace header added for you). Throws `ApiError` with `.status` and `.message`.
- `lib/workspace.tsx`: `useWorkspace()` gives `user, workspace, projects, project, pageCount, unreadEnquiries, toShip, currency, setup, loading, selectProject, refresh`.
- `lib/currency.ts`: `formatMoney(minor, currency)`, `parseMajor("12.50")`, `CURRENCIES`, `currencyInfo(code)`. **Money is always minor units (pesewas/cents) as strings.** Default currency is GHS (`useWorkspace().currency`). Never format money any other way.
- Global classes in `globals.css`: `.card`, `.stack`, `.row`, `.spacer`, `.muted`, `.eyebrow`, `.table`, `.chip`, `.skeleton`, `.menu-item`, `kbd`, `.icon-btn`.
- Page header pattern: `.eyebrow` line, `<h1>`, muted one-line subtitle, actions on the right (`.row` + `.spacer`).

## Existing API (read the controller and service under `apps/api/src/modules/<name>` for exact shapes)

`/projects` (GET, POST, GET :id, POST :id/offline) · `/projects/:id/brief` · `/pages` (GET, POST, PATCH :pageId, DELETE) · `/sections/:id` (PUT) · `/ai/draft`, `/ai/sections/:id/rework`, `/ai/suggestions…` · `/claims` · `/assets` (POST returns `{asset, uploadUrl}`; GET `:assetId/link`) · `/publishing` (GET status, POST publish, `PUT address`, `retry`, `cancel`) · `/history` · `/domains` (POST, GET, `:id/recheck`) · `/preview-links` (POST, DELETE) · `/checks` · `GET /review/:token` · `/enquiries` (GET, POST `:id/read`) · `/contact/whatsapp` · `/products` (GET, POST, PATCH, DELETE) · `/store` (GET, PATCH, POST pause) · `/orders` (GET, GET :id, POST `:id/fulfilment`) · `/roles` · `/workspaces/members`. All are under `/projects/:projectId/…` except the public ones.

## New endpoints (the CONTRACT): backend is built later

Build the UI against these, but **it must work today** from the existing endpoints wherever the note says "derive". Wrap each contract call in try/catch. If it fails (404 or 5xx), fall back to the derived version or an honest empty state ("This isn't available yet"). Put the comment `// CONTRACT: name` on every contract call so the backend pass can find them.

| Name | Request and response |
|---|---|
| `customers.list` | `GET /projects/:id/customers?query=` → `[{id,name,email,phone,city,tags[],notes,type:"regular"\|"new"\|"wholesale"\|"lead",orderCount,spentMinor,avgOrderMinor,lastOrderAt,favouriteProduct,createdAt}]`. Derive today from `/orders` (`shopperJson` has name, phone, email, address) and `/enquiries` (`payloadJson` has name, contact, message), grouped by phone or email. |
| `customers.update` | `PATCH /projects/:id/customers/:customerId` `{notes?,tags?,name?,city?}` |
| `discounts.create` | `POST /projects/:id/discounts` `{code,kind:"percent"\|"fixed",percentBp?,amountMinor?,usageLimit?,endsAt?}` → discount. `GET` lists them. |
| `enquiry.thread` | `GET /projects/:id/enquiries/:enquiryId` → enquiry plus `messages:[{id,direction:"inbound"\|"outbound"\|"note",channel:"form"\|"email"\|"whatsapp"\|"phone"\|"note",body,createdAt,deliveryState}]` |
| `enquiry.reply` | `POST /projects/:id/enquiries/:enquiryId/messages` `{body,channel:"email"\|"whatsapp"\|"note"}` → message. Email is sent by the server. WhatsApp returns `{whatsappUrl}` to open. Marks the enquiry "replied". |
| `product.extra` | Product objects gain `costMinor`, `variants:[{id,optionName,name,stock,priceDeltaMinor}]`, `images:[{id,assetId,position,url}]`, `collections:[{id,name}]`, `soldThisMonth`. `PATCH` accepts `costMinor`, `variants` (full replacement), `imageAssetIds` (ordered), `collectionIds`. |
| `collections` | `GET/POST /projects/:id/collections` `[{id,name,productCount}]`, `DELETE …/:collectionId` |
| `orders.create` | `POST /projects/:id/orders` `{items:[{productId,quantity,variantId?}],shopper:{name,phone,email?,address?},paid:boolean,note?}` → order |
| `orders.bulk` | `POST /projects/:id/orders/bulk-fulfil` `{orderIds[],state:"in_progress"\|"fulfilled"\|"cancelled"}` |
| `analytics` | `GET /projects/:id/analytics?range=7\|30\|90` → `{revenueMinor,revenuePrevMinor,orders,ordersPrev,conversionPct\|null,avgOrderMinor,avgOrderPrevMinor,daily:[{date,revenueMinor,orders}],funnel:{visited,viewedProduct,addedToCart,startedCheckout,ordered}\|null,sources:[{source,share,orders}]\|null,tracking:boolean}`. Derive revenue, orders, average and the daily series from `/orders`. `funnel`, `sources` and `conversionPct` exist only with this endpoint. When missing, say visit tracking isn't collecting yet. |
| `editor.changes` | `GET /projects/:id/changes` → `[{id,area,summary,beforeText,afterText,createdAt}]` (draft edits not yet live). Fallback: `project.hasUnpublished`. |
| `editor.structure` | `POST /projects/:id/pages/:pageId/sections` `{kind,position?}`; `DELETE /projects/:id/sections/:sectionId`; `POST …/sections/:id/duplicate`; `POST …/sections/:id/move` `{direction:"up"\|"down"}`; `POST /projects/:id/pages/reorder` `{pageIds[]}` |
| `publish.restore` | `POST /projects/:id/publishing/restore` `{releaseId}` |
| `publish.address` | `GET /projects/:id/publishing/address-available?subdomain=` → `{available:boolean}` |
| `domains.dns` | Domain objects from `GET /domains` gain `dnsRecords:[{type,name,value}]` and `state:"pending"\|"active"\|"failed"` |

## Voice and region

Ghana first: GH₵, mobile money (MTN, Telecel, AirtelTigo), WhatsApp, local delivery, cities such as Accra, Kumasi, Tema, Takoradi. Plain, short sentences. No jargon. Buttons say what they do ("Mark as shipped", not "Submit").

## Final report

End with: files created or changed, which endpoints you call (existing and contract), and anything left unfinished or any change you need in files you don't own.
