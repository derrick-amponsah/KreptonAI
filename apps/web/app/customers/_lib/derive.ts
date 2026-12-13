import { contactKey, isEmail, whatsappNumber } from "./contact";

export type Shopper = { name?: string; phone?: string; email?: string; address?: string };
export type OrderItem = { nameSnapshot: string; quantity: number };
export type OrderRow = {
  id: string; reference: string; createdAt: string; shopperJson: Shopper; currency: string; totalMinor: string;
  paymentState: "pending" | "paid" | "failed"; fulfilmentState: "new" | "in_progress" | "fulfilled" | "cancelled"; items?: OrderItem[];
};
export type EnquiryRow = { id: string; status: "new" | "read" | "replied"; createdAt: string; payloadJson: { name?: string; contact?: string; message?: string } };
/** CONTRACT: customers.list row. */
export type ContractCustomer = {
  id: string; name?: string; email?: string | null; phone?: string | null; city?: string | null; tags?: string[]; notes?: string | null;
  type?: "regular" | "new" | "wholesale" | "lead"; orderCount?: number; spentMinor?: string; avgOrderMinor?: string; lastOrderAt?: string | null;
  favouriteProduct?: string | null; createdAt?: string;
};

export type CustomerType = "regular" | "new" | "wholesale" | "lead" | "customer";
export type Person = {
  key: string; aliases: Set<string>; recordId?: string; name: string; phone: string; email: string; city: string; tags: string[]; notes: string;
  orderCount: number; spentMinor: bigint; currency: string; avgMinor: bigint; lastOrderAt: string | null; favourite: string; firstSeen: string;
  type: CustomerType; orders: OrderRow[]; enquiries: EnquiryRow[]; unreplied: number;
};

const DAY = 86_400_000;

function area(address?: string) {
  const parts = (address ?? "").split(/[,\n]/).map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1]! : "";
}

export function deriveCustomers(orders: OrderRow[], enquiries: EnquiryRow[], contract: ContractCustomer[] | null, shopCurrency: string, now = Date.now()): Person[] {
  const people: Person[] = [];
  const byAlias = new Map<string, Person>();
  const spentBy = new Map<Person, Map<string, bigint>>();
  const bought = new Map<Person, Map<string, number>>();

  function find(aliases: string[], make: () => Person) {
    let p = aliases.map((a) => byAlias.get(a)).find(Boolean);
    if (!p) { p = make(); people.push(p); }
    for (const a of aliases) { byAlias.set(a, p); p.aliases.add(a); }
    return p;
  }
  const blank = (key: string, at: string): Person => ({
    key, aliases: new Set(), name: "", phone: "", email: "", city: "", tags: [], notes: "", orderCount: 0, spentMinor: 0n, currency: shopCurrency,
    avgMinor: 0n, lastOrderAt: null, favourite: "", firstSeen: at, type: "customer", orders: [], enquiries: [], unreplied: 0,
  });
  const seen = (p: Person, at: string) => { if (new Date(at) < new Date(p.firstSeen)) p.firstSeen = at; };

  for (const o of orders) {
    const sh = o.shopperJson ?? {};
    const keys = [contactKey(sh.phone), contactKey(sh.email)].filter(Boolean);
    if (keys.length === 0) continue;
    const p = find(keys, () => blank(keys[0]!, o.createdAt));
    seen(p, o.createdAt);
    if (!p.name && sh.name) p.name = sh.name;
    if (!p.phone && sh.phone) p.phone = sh.phone;
    if (!p.email && sh.email) p.email = sh.email;
    if (!p.city) p.city = area(sh.address);
    p.orders.push(o);
    if (o.paymentState === "paid") {
      p.orderCount += 1;
      const m = spentBy.get(p) ?? new Map<string, bigint>();
      m.set(o.currency, (m.get(o.currency) ?? 0n) + BigInt(o.totalMinor));
      spentBy.set(p, m);
      if (!p.lastOrderAt || o.createdAt > p.lastOrderAt) p.lastOrderAt = o.createdAt;
      const b = bought.get(p) ?? new Map<string, number>();
      for (const it of o.items ?? []) b.set(it.nameSnapshot, (b.get(it.nameSnapshot) ?? 0) + it.quantity);
      bought.set(p, b);
    }
  }

  for (const e of enquiries) {
    const { name, contact } = e.payloadJson ?? {};
    const key = contactKey(contact);
    if (!key) continue;
    const p = find([key], () => blank(key, e.createdAt));
    seen(p, e.createdAt);
    if (!p.name && name) p.name = name;
    if (contact && isEmail(contact)) { if (!p.email) p.email = contact.trim(); }
    else if (contact && whatsappNumber(contact)) { if (!p.phone) p.phone = contact.trim(); }
    p.enquiries.push(e);
    if (e.status !== "replied") p.unreplied += 1;
  }

  // CONTRACT: customers.list adds record ids, tags, notes and names the owner has edited.
  for (const c of contract ?? []) {
    const keys = [contactKey(c.phone), contactKey(c.email)].filter(Boolean);
    const p = keys.length ? find(keys, () => blank(keys[0]!, c.createdAt ?? new Date(now).toISOString())) : null;
    if (!p) continue;
    p.recordId = c.id;
    if (c.name) p.name = c.name;
    if (c.phone && !p.phone) p.phone = c.phone;
    if (c.email && !p.email) p.email = c.email;
    if (c.city) p.city = c.city;
    p.tags = c.tags ?? [];
    p.notes = c.notes ?? "";
    if (!spentBy.has(p) && c.spentMinor) {
      p.orderCount = c.orderCount ?? 0;
      spentBy.set(p, new Map([[shopCurrency, BigInt(c.spentMinor)]]));
      p.lastOrderAt = c.lastOrderAt ?? null;
      p.favourite = c.favouriteProduct ?? "";
    }
    if (c.createdAt) seen(p, c.createdAt);
  }

  for (const p of people) {
    const m = spentBy.get(p);
    if (m && m.size) {
      const main = m.has(shopCurrency) ? shopCurrency : [...m.entries()].sort((a, b) => (b[1] > a[1] ? 1 : -1))[0]![0];
      p.currency = main;
      p.spentMinor = m.get(main) ?? 0n;
    }
    p.avgMinor = p.orderCount > 0 ? p.spentMinor / BigInt(p.orderCount) : 0n;
    const b = bought.get(p);
    if (b && b.size) p.favourite = [...b.entries()].sort((x, y) => y[1] - x[1])[0]![0];
    p.orders.sort((a, b2) => b2.createdAt.localeCompare(a.createdAt));
    p.enquiries.sort((a, b2) => b2.createdAt.localeCompare(a.createdAt));
    if (!p.name) p.name = p.email || p.phone || "Someone";
    p.type = p.tags.some((t) => t.toLowerCase() === "wholesale") ? "wholesale"
      : p.orderCount >= 3 ? "regular"
      : p.orderCount === 0 ? "lead"
      : now - new Date(p.firstSeen).getTime() <= 30 * DAY ? "new" : "customer";
  }
  return people.sort((a, b) => (b.spentMinor > a.spentMinor ? 1 : b.spentMinor < a.spentMinor ? -1 : a.name.localeCompare(b.name)));
}

export const TYPE_LABEL: Record<CustomerType, string> = { regular: "Regular", new: "New", wholesale: "Wholesale", lead: "Lead", customer: "Customer" };
export const TYPE_TONE: Record<CustomerType, "success" | "info" | "warning" | "neutral"> = { regular: "success", new: "info", wholesale: "warning", lead: "neutral", customer: "neutral" };
