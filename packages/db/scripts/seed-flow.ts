import { systemDb as db } from "../src/system";
import { scryptSync, randomBytes } from "node:crypto";

// Extra demo accounts, one per application flow. Safe to run again: an account
// that already exists is left alone. Run after seed.ts (it adds people to Ama's Kitchen).
// Every account uses the password below.
const PASSWORD = "demo-password-1";
const TERMS = "2026-12-08";

function hash(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

type Person = { email: string; firstName: string; lastName: string; phone: string; verified?: boolean; suspended?: boolean };

async function createUser(p: Person) {
  const existing = await db.user.findUnique({ where: { email: p.email } });
  if (existing) return { user: existing, created: false };
  const user = await db.user.create({
    data: {
      email: p.email, firstName: p.firstName, lastName: p.lastName, phoneCountryCode: "+233", phoneNumber: p.phone,
      passwordHash: hash(PASSWORD), emailVerifiedAt: p.verified === false ? null : new Date(),
      status: p.suspended ? "suspended" : "active",
      identities: { create: { provider: "password", providerUserId: p.email, emailAtProvider: p.email } },
      termsAcceptances: { create: [{ document: "terms", version: TERMS }, { document: "privacy", version: TERMS }] },
    },
  });
  return { user, created: true };
}

async function ownWorkspace(userId: string, name: string) {
  const ws = await db.workspace.create({ data: { name, ownerUserId: userId } });
  await db.workspaceMember.create({ data: { workspaceId: ws.id, userId, role: "owner" } });
  return ws;
}

async function markServed(workspaceId: string, projectId: string, userId: string) {
  // The public shop only answers for a site with a served release. This stands in for a first
  // publish; publishing from the app replaces it with a real build.
  const r = await db.release.upsert({
    where: { projectId_version: { projectId, version: 1 } }, update: {},
    create: { workspaceId, projectId, version: 1, snapshotKey: `seed/${projectId}/v1`, state: "live", releasedBy: userId },
  });
  await db.siteAddress.update({ where: { projectId }, data: { targetReleaseId: r.id, servedReleaseId: r.id, servedConfirmedAt: new Date() } });
}

async function main() {
  const out: { email: string; flow: string }[] = [];
  const ama = await db.user.findUnique({ where: { email: "ama@example.com" } });
  const amaWs = ama ? await db.workspace.findFirst({ where: { ownerUserId: ama.id } }) : null;
  const amaProject = amaWs ? await db.project.findFirst({ where: { workspaceId: amaWs.id } }) : null;

  // 1. Brand-new owner: verified, empty workspace -> Welcome / brief / first site.
  {
    const { user, created } = await createUser({ email: "new.owner@example.com", firstName: "Efua", lastName: "Owusu", phone: "245550201" });
    if (created) await ownWorkspace(user.id, "Efua’s business");
    out.push({ email: user.email, flow: "New owner, no site yet: welcome, brief and setup guide" });
  }

  // 2. Signed up but never confirmed their email -> verification banner and resend.
  {
    const { user, created } = await createUser({ email: "unverified@example.com", firstName: "Yaw", lastName: "Boateng", phone: "245550202", verified: false });
    if (created) await ownWorkspace(user.id, "Yaw’s business");
    out.push({ email: user.email, flow: "Email not confirmed: banner with 'resend' link" });
  }

  // 3. Website owner with a live site, an enquiry form and messages in the inbox.
  {
    const { user, created } = await createUser({ email: "kwame@example.com", firstName: "Kwame", lastName: "Asante", phone: "245550203" });
    if (created) {
      const ws = await ownWorkspace(user.id, "Asante Tailoring");
      const p = await db.project.create({ data: { workspaceId: ws.id, ownerUserId: user.id, type: "website", name: "Asante Tailoring", status: "live", hasUnpublished: false } });
      await db.projectRoleGrant.create({ data: { workspaceId: ws.id, projectId: p.id, userId: user.id, role: "owner", grantedBy: user.id } });
      await db.brief.create({
        data: {
          workspaceId: ws.id, projectId: p.id, businessName: "Asante Tailoring", audience: "Professionals in Accra who want made-to-measure clothing",
          purpose: "Get people to book a fitting", mainAction: "enquiry", tone: "Warm and confident",
          contactJson: { phone: "+233245550203", email: user.email }, factsJson: { location: "Osu, Accra", hours: "Mon–Sat, 9am–6pm" },
        },
      });
      const home = await db.page.create({ data: { workspaceId: ws.id, projectId: p.id, slug: "home", title: "Home", navLabel: "Home", navOrder: 0 } });
      await db.pageSection.createMany({
        data: [
          { workspaceId: ws.id, pageId: home.id, kind: "hero", position: 0, contentJson: { heading: "Made-to-measure tailoring in Osu", body: "Suits, kaftans and dresses cut for you.", cta: "Book a fitting" } },
          { workspaceId: ws.id, pageId: home.id, kind: "services", position: 1, contentJson: { heading: "What we make", items: ["Suits", "Kaftans", "Wedding wear", "Alterations"] } },
          { workspaceId: ws.id, pageId: home.id, kind: "contact", position: 2, contentJson: { heading: "Visit the studio", body: "Osu, Accra. Mon–Sat, 9am–6pm." } },
        ],
      });
      await db.page.create({ data: { workspaceId: ws.id, projectId: p.id, slug: "about", title: "About", navLabel: "About", navOrder: 1 } });
      await db.siteAddress.create({ data: { workspaceId: ws.id, projectId: p.id, subdomain: "asante-tailoring", visibility: "public" } });
      await markServed(ws.id, p.id, user.id);
      await db.contactLink.create({ data: { workspaceId: ws.id, projectId: p.id, kind: "whatsapp", value: "+233245550203", verifiedAt: new Date(), openingMessage: "Hello, I'd like to book a fitting." } });
      const form = await db.enquiryForm.create({
        data: { workspaceId: ws.id, projectId: p.id, recipientEmail: user.email, fieldsJson: ["name", "contact", "message"], noticeText: "We reply within one working day." },
      });
      const msgs: [string, string, string, "new" | "read" | "replied", number][] = [
        ["Abena Darko", "abena.darko@example.com", "Do you make bridesmaid dresses? We need five for March.", "new", 1],
        ["Kojo Addo", "+233 24 555 0301", "How much is a two-piece suit, and how long does it take?", "new", 5],
        ["Esi Quaye", "esi.quaye@example.com", "Can I bring my own fabric for a kaftan?", "read", 26],
        ["Nana Ofori", "+233 20 555 0302", "Thanks for the quick alteration last week!", "replied", 74],
      ];
      for (const [name, contact, message, status, hoursAgo] of msgs) {
        await db.enquiry.create({ data: { workspaceId: ws.id, projectId: p.id, formId: form.id, status, payloadJson: { name, contact, message }, createdAt: new Date(Date.now() - hoursAgo * 3_600_000) } });
      }
    }
    out.push({ email: user.email, flow: "Website owner with a live site and an inbox of enquiries" });
  }

  // 4–5. Teammates on Ama's Kitchen with limited project roles.
  if (ama && amaWs && amaProject) {
    for (const [p, role, finance, flow] of [
      [{ email: "editor@example.com", firstName: "Akosua", lastName: "Badu", phone: "245550204" }, "editor", false, "Teammate on Ama’s Kitchen who can edit but not publish"],
      [{ email: "reviewer@example.com", firstName: "Kofi", lastName: "Annan-Mensah", phone: "245550205" }, "reviewer", false, "Teammate on Ama’s Kitchen who can only review"],
      [{ email: "operator@example.com", firstName: "Adjoa", lastName: "Sarpong", phone: "245550206" }, "merchant_operator", true, "Shop operator on Ama’s Kitchen: products and orders"],
    ] as const) {
      const { user, created } = await createUser(p);
      if (created) {
        await db.workspaceMember.create({ data: { workspaceId: amaWs.id, userId: user.id, role: "member", invitedBy: ama.id } });
        await db.projectRoleGrant.create({ data: { workspaceId: amaWs.id, projectId: amaProject.id, userId: user.id, role, financeAccess: finance, grantedBy: ama.id } });
      }
      out.push({ email: user.email, flow });
    }

    // Give Ama's store products and orders so the shop, products and orders screens have data.
    if ((await db.product.count({ where: { projectId: amaProject.id } })) === 0) {
      const w = amaWs.id, pid = amaProject.id;
      const items: [string, string, bigint, number | null, "published" | "draft"][] = [
        ["Jollof rice & chicken", "Smoky party jollof with grilled chicken.", 6500n, 40, "published"],
        ["Waakye special", "Waakye with egg, wele, gari and shito.", 4500n, 30, "published"],
        ["Kelewele (large)", "Spicy fried plantain with roasted peanuts.", 2500n, null, "published"],
        ["Banku & tilapia", "Grilled tilapia with banku and pepper.", 8000n, 15, "published"],
        ["Sobolo (1 litre)", "Chilled hibiscus drink with ginger.", 2000n, 3, "published"],
        ["Weekend party tray", "Coming soon: serves 10.", 45000n, null, "draft"],
      ];
      const products: { id: string; name: string; priceMinor: bigint }[] = [];
      for (const [name, description, priceMinor, stock, state] of items) {
        products.push(await db.product.create({ data: { workspaceId: w, projectId: pid, name, description, priceMinor, currency: "GHS", stock, state } }));
      }
      await db.siteAddress.upsert({ where: { projectId: pid }, update: {}, create: { workspaceId: w, projectId: pid, subdomain: "amas-kitchen", visibility: "public" } });
      await markServed(w, pid, ama.id);
      await db.project.update({ where: { id: pid }, data: { status: "live", hasUnpublished: false } });
      await db.storeSettings.update({ where: { projectId: pid }, data: { checkoutEnabled: true } });

      const orders: [string, [number, number][], "paid" | "pending" | "failed", "new" | "in_progress" | "fulfilled" | "cancelled", number, object][] = [
        ["AK-1001", [[0, 2], [4, 1]], "paid", "new", 2, { name: "Abena Darko", phone: "+233245550401", email: "abena.darko@example.com", address: "East Legon, Accra" }],
        ["AK-1002", [[1, 1], [2, 2]], "paid", "in_progress", 6, { name: "Kojo Addo", phone: "+233245550402", address: "Osu, Accra" }],
        ["AK-1003", [[3, 1]], "paid", "fulfilled", 30, { name: "Esi Quaye", phone: "+233245550403", email: "esi.quaye@example.com", address: "Tema Comm. 25" }],
        ["AK-1004", [[0, 1]], "pending", "new", 1, { name: "Nana Ofori", phone: "+233205550404", address: "Spintex Road" }],
        ["AK-1005", [[2, 3]], "failed", "cancelled", 50, { name: "Yaa Asantewaa", phone: "+233205550405", address: "Madina" }],
      ];
      for (const [ref, lines, paymentState, fulfilmentState, hoursAgo, shopper] of orders) {
        const subtotal = lines.reduce((s, [i, q]) => s + products[i].priceMinor * BigInt(q), 0n);
        const delivery = 2000n, total = subtotal + delivery;
        const money = (m: bigint) => ({ amountMinor: m.toString(), currency: "GHS" });
        await db.order.create({
          data: {
            workspaceId: w, projectId: pid, reference: ref, checkoutId: `seed-${ref}`, currency: "GHS",
            subtotalMinor: subtotal, deliveryMinor: delivery, taxMinor: 0n, totalMinor: total,
            totalsJson: { currency: "GHS", subtotal: money(subtotal), delivery: money(delivery), taxes: [], total: money(total) },
            paymentState, fulfilmentState, shopperJson: shopper, createdAt: new Date(Date.now() - hoursAgo * 3_600_000),
            items: { create: lines.map(([i, q]) => ({ workspaceId: w, productId: products[i].id, nameSnapshot: products[i].name, unitPriceMinor: products[i].priceMinor, quantity: q })) },
          },
        });
      }
    }
  } else {
    console.warn("ama@example.com not found: run seed.ts first to get the teammate accounts and shop data.");
  }

  // 6. Suspended account -> sign-in is refused with a clear message.
  {
    const { user } = await createUser({ email: "suspended@example.com", firstName: "Kwesi", lastName: "Appiah", phone: "245550207", suspended: true });
    out.push({ email: user.email, flow: "Suspended account: sign-in is refused" });
  }

  console.log(`\nAll accounts use the password: ${PASSWORD}\n`);
  console.table(out);
}
main().finally(() => db.$disconnect());
