import { systemDb as db } from "../src/system";

/**
 * Test data for the dashboard screens: site pages, product variants and collections, customers,
 * 30 days of orders and visits, discount codes, message threads, release history and unpublished changes.
 * Run after seed.ts and seed-flow.ts. Safe to run again: it does nothing once Ama's collections exist.
 * Logins (password demo-password-1): ama@example.com (owner), kwame@example.com, operator@example.com,
 * editor@example.com, reviewer@example.com, new.owner@example.com, unverified@example.com.
 */

// Small deterministic random so the charts look the same every time.
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261213);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]!;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
const daysAgo = (d: number, hour = 12) => { const x = new Date(); x.setUTCDate(x.getUTCDate() - d); x.setUTCHours(hour, Math.floor(rand() * 60), 0, 0); return x; };
const money = (m: bigint) => ({ amountMinor: m.toString(), currency: "GHS" });

const PEOPLE = [
  { name: "Abena Darko", phone: "233245550401", email: "abena.darko@example.com", city: "East Legon, Accra", notes: "Orders for the office every Friday. Prefers less pepper.", tags: [] as string[] },
  { name: "Kojo Addo", phone: "233245550402", email: null, city: "Osu, Accra", notes: "", tags: [] },
  { name: "Esi Quaye", phone: "233245550403", email: "esi.quaye@example.com", city: "Tema Community 25", notes: "Loves the kelewele.", tags: [] },
  { name: "Nana Ofori", phone: "233205550404", email: null, city: "Spintex Road, Accra", notes: "", tags: [] },
  { name: "Yaa Asantewaa", phone: "233205550405", email: null, city: "Madina, Accra", notes: "", tags: [] },
  { name: "Adwoa Catering", phone: "233245550406", email: "orders@adwoacatering.example.com", city: "Cantonments, Accra", notes: "Wholesale. Orders 20+ trays for events. Invoice on delivery.", tags: ["wholesale"] },
  { name: "Kwesi Mensah", phone: "233245550407", email: null, city: "Kasoa", notes: "", tags: [] },
  { name: "Efua Boateng", phone: "233205550408", email: "efua.b@example.com", city: "Dzorwulu, Accra", notes: "Allergic to groundnuts. Always ask.", tags: [] },
];

async function main() {
  const ama = await db.user.findUnique({ where: { email: "ama@example.com" } });
  const ws = ama ? await db.workspace.findFirst({ where: { ownerUserId: ama.id } }) : null;
  const project = ws ? await db.project.findFirst({ where: { workspaceId: ws.id, type: "store" } }) : null;
  if (!ama || !ws || !project) { console.warn("Run seed.ts and seed-flow.ts first."); return; }
  if ((await db.collection.count({ where: { projectId: project.id } })) > 0) { console.log("Dashboard data already seeded."); return; }
  const w = ws.id, pid = project.id;

  // --- Brief and pages -------------------------------------------------------------------------
  if (!(await db.brief.findUnique({ where: { projectId: pid } }))) {
    await db.brief.create({
      data: {
        workspaceId: w, projectId: pid, businessName: "Ama’s Kitchen", audience: "Busy people in Accra who want proper home-cooked Ghanaian food delivered",
        purpose: "Take orders for meals and party trays", mainAction: "buy", tone: "Warm and friendly",
        contactJson: { phone: "+233245550123", whatsapp: "+233245550123", email: "ama@example.com", address: "East Legon, Accra" },
        factsJson: { hours: "Mon–Sat, 10am–8pm", delivery: "Accra and Tema, GH₵20 flat" },
      },
    });
  }
  if ((await db.page.count({ where: { projectId: pid } })) === 0) {
    const mk = async (slug: string, title: string, navOrder: number, sections: { kind: string; content: object }[]) => {
      const page = await db.page.create({ data: { workspaceId: w, projectId: pid, slug, title, navLabel: title, navOrder } });
      await db.pageSection.createMany({ data: sections.map((s, i) => ({ workspaceId: w, pageId: page.id, kind: s.kind, position: i, contentJson: s.content })) });
    };
    await mk("home", "Home", 0, [
      { kind: "hero", content: { heading: "Home-cooked Ghanaian food, delivered", body: "Jollof, waakye, banku and more, made fresh every day and brought to your door in Accra and Tema.", cta: { label: "Order now", action: "buy" }, layout: "split", background: "cream" } },
      { kind: "menu", content: { heading: "Today’s favourites", items: [{ title: "Jollof rice & chicken", detail: "Smoky party jollof with grilled chicken", price: "GH₵ 65" }, { title: "Waakye special", detail: "With egg, wele, gari and shito", price: "GH₵ 45" }, { title: "Banku & tilapia", detail: "Grilled tilapia with pepper", price: "GH₵ 80" }] } },
      { kind: "hours", content: { heading: "When we cook", body: "Monday to Saturday, 10am to 8pm. Orders before 4pm are delivered the same day." } },
      { kind: "contact", content: { heading: "Questions? Say hello", body: "Call or WhatsApp +233 24 555 0123.", cta: { label: "Chat on WhatsApp", action: "whatsapp" } } },
    ]);
    await mk("menu", "Menu", 1, [{ kind: "menu", content: { heading: "Full menu", items: [{ title: "Jollof rice & chicken", price: "GH₵ 65" }, { title: "Waakye special", price: "GH₵ 45" }, { title: "Kelewele (large)", price: "GH₵ 25" }, { title: "Banku & tilapia", price: "GH₵ 80" }, { title: "Sobolo (1 litre)", price: "GH₵ 20" }] } }]);
    await mk("about", "About", 2, [{ kind: "text", content: { heading: "Ama’s story", body: "I started cooking for friends and family in East Legon. Today we feed hundreds of people every week, with the same recipes my mother taught me." } }]);
    await mk("contact", "Contact", 3, [{ kind: "contact", content: { heading: "Order or ask", body: "We reply within the hour during opening times.", cta: { label: "Call us", action: "call" } } }]);
  }

  // --- Products: cost, variants, collections ---------------------------------------------------
  const products = await db.product.findMany({ where: { projectId: pid } });
  const byName = (n: string) => products.find((p) => p.name.startsWith(n));
  const costs: Record<string, bigint> = { Jollof: 3200n, Waakye: 2000n, Kelewele: 900n, Banku: 4200n, Sobolo: 700n, Weekend: 22000n };
  for (const p of products) {
    const key = Object.keys(costs).find((k) => p.name.startsWith(k));
    if (key) await db.product.update({ where: { id: p.id }, data: { costMinor: costs[key] } });
  }
  const jollof = byName("Jollof"), sobolo = byName("Sobolo"), waakye = byName("Waakye");
  if (jollof) await db.productVariant.createMany({ data: [
    { workspaceId: w, projectId: pid, productId: jollof.id, optionName: "Size", name: "Regular", stock: 25, priceDeltaMinor: 0n, position: 0 },
    { workspaceId: w, projectId: pid, productId: jollof.id, optionName: "Size", name: "Large", stock: 15, priceDeltaMinor: 1500n, position: 1 },
  ] });
  if (sobolo) await db.productVariant.createMany({ data: [
    { workspaceId: w, projectId: pid, productId: sobolo.id, optionName: "Flavour", name: "Hibiscus & ginger", stock: 2, priceDeltaMinor: 0n, position: 0 },
    { workspaceId: w, projectId: pid, productId: sobolo.id, optionName: "Flavour", name: "Pineapple", stock: 1, priceDeltaMinor: 0n, position: 1 },
  ] });
  if (waakye) await db.productVariant.createMany({ data: [
    { workspaceId: w, projectId: pid, productId: waakye.id, optionName: "Extras", name: "With fish", stock: 20, priceDeltaMinor: 500n, position: 0 },
    { workspaceId: w, projectId: pid, productId: waakye.id, optionName: "Extras", name: "Plain", stock: 10, priceDeltaMinor: 0n, position: 1 },
  ] });
  const meals = await db.collection.create({ data: { workspaceId: w, projectId: pid, name: "Everyday meals" } });
  const drinks = await db.collection.create({ data: { workspaceId: w, projectId: pid, name: "Drinks and sides" } });
  const link = async (c: { id: string }, names: string[]) => {
    for (const n of names) { const p = byName(n); if (p) await db.productCollection.create({ data: { workspaceId: w, productId: p.id, collectionId: c.id } }); }
  };
  await link(meals, ["Jollof", "Waakye", "Banku"]);
  await link(drinks, ["Kelewele", "Sobolo"]);

  // --- Customers and a month of orders ---------------------------------------------------------
  const customers = [];
  for (const p of PEOPLE) {
    customers.push(await db.customer.create({ data: { workspaceId: w, projectId: pid, name: p.name, phone: p.phone, email: p.email, city: p.city, notes: p.notes || null, tags: p.tags, marketingOk: true, createdAt: daysAgo(Math.floor(rand() * 40) + 10) } }));
  }
  const published = products.filter((p) => p.state === "published");
  const existing = await db.order.findMany({ where: { projectId: pid }, orderBy: { createdAt: "asc" } });
  for (const o of existing) {
    const phone = ((o.shopperJson as { phone?: string })?.phone ?? "").replace(/\D/g, "");
    const c = customers.find((x) => x.phone === phone);
    if (c) await db.order.update({ where: { id: o.id }, data: { customerId: c.id } });
  }
  const start = 1100;
  for (let i = 0; i < 44; i++) {
    const d = i < 6 ? 0 : Math.floor(rand() * 30) + (i < 10 ? 1 : 0); // a few today, the rest across the month
    const person = i % 9 === 0 ? customers[5]! : customers[Math.floor(rand() * 5)]!; // the caterer orders often
    const wholesale = person.tags.includes("wholesale");
    const lineCount = wholesale ? 2 : 1 + Math.floor(rand() * 2);
    const lines = Array.from({ length: lineCount }, () => ({ p: pick(published), q: wholesale ? 6 + Math.floor(rand() * 10) : 1 + Math.floor(rand() * 3) }));
    const subtotal = lines.reduce((s, l) => s + l.p.priceMinor * BigInt(l.q), 0n);
    const delivery = wholesale ? 0n : 2000n, total = subtotal + delivery;
    const when = d === 0 ? hoursAgo(1 + Math.floor(rand() * 9)) : daysAgo(d, 9 + Math.floor(rand() * 10));
    const old = d > 3;
    await db.order.create({
      data: {
        workspaceId: w, projectId: pid, reference: `AK-${start + i}`, checkoutId: `seed-dash-${i}`, currency: "GHS",
        subtotalMinor: subtotal, deliveryMinor: delivery, taxMinor: 0n, totalMinor: total,
        totalsJson: { currency: "GHS", subtotal: money(subtotal), delivery: money(delivery), taxes: [], total: money(total) },
        paymentState: "paid", fulfilmentState: old ? "fulfilled" : d === 0 ? "new" : "in_progress",
        shopperJson: { name: person.name, phone: `+${person.phone}`, email: person.email ?? undefined, address: person.city }, customerId: person.id,
        createdAt: when, source: "online",
        items: { create: lines.map((l) => ({ workspaceId: w, productId: l.p.id, nameSnapshot: l.p.name, unitPriceMinor: l.p.priceMinor, quantity: l.q })) },
      },
    });
  }

  // --- Discounts -------------------------------------------------------------------------------
  await db.discount.createMany({ data: [
    { workspaceId: w, projectId: pid, code: "WELCOME10", kind: "percent", percentBp: 1000, active: true, usageLimit: 100, timesUsed: 7 },
    { workspaceId: w, projectId: pid, code: "FREEDELIVERY", kind: "fixed", amountMinor: 2000n, active: true, usageLimit: 50, timesUsed: 12 },
    { workspaceId: w, projectId: pid, code: "CHRISTMAS15", kind: "percent", percentBp: 1500, active: true, endsAt: new Date(Date.now() + 14 * 86_400_000), timesUsed: 0 },
    { workspaceId: w, projectId: pid, code: "OLDPROMO", kind: "percent", percentBp: 500, active: false, endsAt: daysAgo(40), timesUsed: 31 },
  ] });

  // --- Messages: enquiry form and threads ------------------------------------------------------
  const form = (await db.enquiryForm.findFirst({ where: { projectId: pid } })) ?? await db.enquiryForm.create({
    data: { workspaceId: w, projectId: pid, recipientEmail: "ama@example.com", fieldsJson: ["name", "contact", "message"], noticeText: "We reply within one working day." },
  });
  const threads: { who: number; msg: string; status: "new" | "read" | "replied"; at: number; replies?: { dir: "outbound" | "note" | "inbound"; channel: "email" | "whatsapp" | "note" | "form"; body: string; at: number }[] }[] = [
    { who: 5, msg: "Hello Ama, we have a wedding reception on 20 December, about 150 guests. Can you do jollof with chicken and waakye? What would the price and lead time be?", status: "replied", at: 52,
      replies: [
        { dir: "outbound", channel: "email", body: "Hello Adwoa, congratulations! For 150 guests I suggest 12 large trays of jollof with chicken and 6 of waakye. That is GH₵ 1,980 for the food plus free delivery. We need 5 days’ notice. Shall I book 20 December?", at: 49 },
        { dir: "inbound", channel: "form", body: "Yes please book it. Can we pay half now and half on delivery?", at: 30 },
        { dir: "note", channel: "note", body: "Agreed 50% deposit by MoMo. Remind her on 15 Dec.", at: 29 },
      ] },
    { who: 0, msg: "Hi, do you deliver to East Legon on Sundays? I would like 10 waakye packs for a church lunch.", status: "new", at: 3 },
    { who: 7, msg: "Is the banku and tilapia made without groundnut oil? I have an allergy.", status: "new", at: 9 },
    { who: 2, msg: "Thank you for the kelewele last week. Please can I get the same on Friday?", status: "replied", at: 80,
      replies: [{ dir: "outbound", channel: "whatsapp", body: "Of course Esi! Friday is booked. See you then.", at: 78 }] },
    { who: 3, msg: "Do you have vegetarian options?", status: "read", at: 26 },
  ];
  for (const t of threads) {
    const c = customers[t.who]!;
    const contact = c.email ?? `+${c.phone}`;
    const e = await db.enquiry.create({
      data: {
        workspaceId: w, projectId: pid, formId: form.id, status: t.status, customerId: c.id, subject: t.msg.slice(0, 60),
        payloadJson: { name: c.name, contact, message: t.msg }, createdAt: hoursAgo(t.at), lastActivityAt: hoursAgo(t.replies?.at(-1)?.at ?? t.at),
      },
    });
    await db.enquiryMessage.create({ data: { workspaceId: w, projectId: pid, enquiryId: e.id, direction: "inbound", channel: "form", body: t.msg, createdAt: hoursAgo(t.at) } });
    for (const r of t.replies ?? []) {
      await db.enquiryMessage.create({ data: { workspaceId: w, projectId: pid, enquiryId: e.id, direction: r.dir, channel: r.channel, body: r.body, authorUserId: r.dir === "inbound" ? null : ama.id, createdAt: hoursAgo(r.at) } });
    }
  }
  // Kwame's older enquiries get a first message and subject too, so his inbox has threads.
  for (const e of await db.enquiry.findMany({ where: { messages: { none: {} } } })) {
    const m = (e.payloadJson as { message?: string })?.message ?? "";
    await db.enquiry.update({ where: { id: e.id }, data: { subject: m.slice(0, 60) } });
    await db.enquiryMessage.create({ data: { workspaceId: e.workspaceId, projectId: e.projectId, enquiryId: e.id, direction: "inbound", channel: "form", body: m, createdAt: e.createdAt } });
  }

  // --- Release history and unpublished changes -------------------------------------------------
  const addr = await db.siteAddress.findUnique({ where: { projectId: pid } });
  if (addr) {
    const old = await db.release.findFirst({ where: { projectId: pid }, orderBy: { version: "asc" } });
    const mkRelease = async (version: number, summary: string, when: Date, state: "live" | "superseded") => {
      const r = await db.release.upsert({
        where: { projectId_version: { projectId: pid, version } }, update: { summary, state },
        create: { workspaceId: w, projectId: pid, version, snapshotKey: `seed/${pid}/v${version}`, state, releasedBy: ama.id, releasedAt: when, summary },
      });
      await db.auditLog.create({ data: { workspaceId: w, projectId: pid, actorId: ama.id, action: "site.publish_started", targetType: "release", targetId: r.id, detailJson: { version }, createdAt: when } });
      return r;
    };
    if (old) await db.release.update({ where: { id: old.id }, data: { summary: "Store opened", state: "superseded" } });
    await mkRelease(2, "Added the weekend party tray", daysAgo(12), "superseded");
    const live = await mkRelease(3, "New Christmas delivery banner", daysAgo(3), "live");
    await db.siteAddress.update({ where: { projectId: pid }, data: { targetReleaseId: live.id, servedReleaseId: live.id, servedConfirmedAt: new Date() } });
    await db.draftChange.createMany({ data: [
      { workspaceId: w, projectId: pid, area: "Home › Hero", summary: "Headline changed", beforeText: "Handmade for your slow mornings", afterText: "Home-cooked Ghanaian food, delivered", authorUserId: ama.id, createdAt: hoursAgo(5) },
      { workspaceId: w, projectId: pid, area: "Home › Hero", summary: "Layout changed", beforeText: "Centred", afterText: "Split, photo on the right", authorUserId: ama.id, createdAt: hoursAgo(4) },
    ] });
    await db.project.update({ where: { id: pid }, data: { hasUnpublished: true, status: "live" } });
  }

  // --- 30 days of visits for the Analytics screen ----------------------------------------------
  const sources = [["instagram", 38], ["whatsapp", 24], ["direct", 18], ["search", 12], ["facebook", 8]] as const;
  const pickSource = () => { let x = rand() * 100; for (const [s, wt] of sources) { if ((x -= wt) < 0) return s; } return "direct"; };
  const events: { workspaceId: string; projectId: string; kind: string; visitorKey: string; source: string; path: string; productId: string | null; createdAt: Date }[] = [];
  let v = 0;
  for (let d = 29; d >= 0; d--) {
    const visitors = 25 + Math.floor(rand() * 40) + (d < 7 ? 15 : 0);
    for (let i = 0; i < visitors; i++) {
      const key = `seed-visitor-${v++}`, source = pickSource(), t = daysAgo(d, 8 + Math.floor(rand() * 12));
      const ev = (kind: string, productId: string | null = null) => events.push({ workspaceId: w, projectId: pid, kind, visitorKey: key, source, path: "/", productId, createdAt: t });
      ev("page_view");
      if (rand() < 0.5) { const p = pick(published); ev("product_view", p.id); if (rand() < 0.28) { ev("add_to_cart", p.id); if (rand() < 0.55) ev("checkout_start"); } }
    }
  }
  for (let i = 0; i < events.length; i += 500) await db.siteEvent.createMany({ data: events.slice(i, i + 500) });

  // Kwame's site gets one unpublished edit so his Domain screen shows a waiting change too.
  const kwame = await db.user.findUnique({ where: { email: "kwame@example.com" } });
  const kp = kwame ? await db.project.findFirst({ where: { ownerUserId: kwame.id } }) : null;
  if (kwame && kp) {
    await db.draftChange.create({ data: { workspaceId: kp.workspaceId, projectId: kp.id, area: "Home › Hero", summary: "Headline changed", beforeText: "Made-to-measure tailoring in Osu", afterText: "Suits and kaftans, cut for you", authorUserId: kwame.id } });
    await db.project.update({ where: { id: kp.id }, data: { hasUnpublished: true } });
  }
  console.log(`Seeded Ama’s Kitchen: ${customers.length} customers, 44 extra orders, ${events.length} visit events, 5 message threads, 4 discount codes, 2 collections, 3 releases.`);
  console.log("Logins (password demo-password-1): ama@example.com, kwame@example.com, operator@example.com, editor@example.com, reviewer@example.com, new.owner@example.com, unverified@example.com");
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
