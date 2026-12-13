import { Injectable } from "@nestjs/common";
import { systemDb } from "@krepton/db";
import { Blocked, NotFound, computeTotals, type Currency, type TaxRule } from "@krepton/shared";
import type { Tx } from "@krepton/db";
import { findPublicSite } from "../../common/public-site";
import { upsertCustomer } from "../customers/upsert-customer";
import type { CheckoutInput, QuoteInput } from "./checkout.schema";
import { orderReference } from "./order-reference";

/** Serialises Totals (bigint) for JSON storage and responses. */
const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

const BAD_CODE = "That code isn't valid";

type BasketLineIn = { productId: string; quantity: number; variantId?: string };

/** Builds priced lines, checking availability and variant stock. Works on any Prisma client or transaction. */
async function buildLines(db: Tx, projectId: string, items: BasketLineIn[]) {
  const products = await db.product.findMany({ where: { id: { in: items.map((i) => i.productId) }, projectId, state: "published" } });
  const variantIds = items.flatMap((i) => (i.variantId ? [i.variantId] : []));
  const variants = variantIds.length ? await db.productVariant.findMany({ where: { id: { in: variantIds }, projectId } }) : [];
  return items.map((i) => {
    const p = products.find((x) => x.id === i.productId);
    if (!p || p.availability !== "available") throw new Blocked("An item in your basket is no longer available.");
    if (p.stock !== null && p.stock < i.quantity) throw new Blocked(`Only ${p.stock} of \u201c${p.name}\u201d left.`);
    let unitPriceMinor = p.priceMinor;
    let variantId: string | null = null;
    let variantName: string | null = null;
    if (i.variantId) {
      const v = variants.find((x) => x.id === i.variantId && x.productId === p.id);
      if (!v) throw new Blocked("An item in your basket is no longer available.");
      if (v.stock !== null && v.stock < i.quantity) throw new Blocked(`Only ${v.stock} of \u201c${p.name} (${v.name})\u201d left.`);
      unitPriceMinor = p.priceMinor + v.priceDeltaMinor;
      variantId = v.id;
      variantName = v.name;
    }
    return { productId: p.id, variantId, variantName, name: p.name, unitPriceMinor, currency: p.currency as Currency, quantity: i.quantity };
  });
}

/** Finds a usable discount. Unknown, inactive, expired or used-up codes all give the same message. */
async function findDiscount(db: Tx, projectId: string, rawCode: string | undefined) {
  const code = rawCode?.trim().toUpperCase();
  if (!code) return null;
  const d = await db.discount.findFirst({ where: { projectId, code } });
  const now = new Date();
  if (!d || !d.active || (d.startsAt && d.startsAt > now) || (d.endsAt && d.endsAt < now) || (d.usageLimit !== null && d.timesUsed >= d.usageLimit)) {
    throw new Blocked(BAD_CODE);
  }
  return d;
}

const asDiscountInput = (d: { code: string; kind: "percent" | "fixed"; percentBp: number | null; amountMinor: bigint | null }) =>
  ({ code: d.code, kind: d.kind, percentBp: d.percentBp, amountMinor: d.amountMinor });

@Injectable()
export class CheckoutService {
  /**
   * Creates ONE pending order per checkoutId (SHP-07) with the full breakdown (KRE-SHP-02),
   * holds stock while payment is pending, and refuses when checkout is paused.
   */
  async createOrder(host: string, input: CheckoutInput) {
    const addr = await findPublicSite(host);
    const existing = await systemDb.order.findUnique({ where: { checkoutId: input.checkoutId } });
    if (existing) return this.summary(existing.id);

    const settings = await systemDb.storeSettings.findUnique({ where: { projectId: addr.projectId } });
    if (!settings?.checkoutEnabled) throw new Blocked("This shop isn't taking online payments yet. Contact the shop on WhatsApp.");
    if (settings.checkoutPaused) throw new Blocked("Checkout is paused for a moment. Contact the shop on WhatsApp to order.");

    const order = await systemDb.$transaction(async (tx) => {
      const lines = await buildLines(tx, addr.projectId, input.items);
      const discount = await findDiscount(tx, addr.projectId, input.discountCode);
      const totals = computeTotals(lines, settings.deliveryChargeMinor, settings.taxRulesJson as unknown as TaxRule[], discount ? asDiscountInput(discount) : null);
      for (const l of lines) {
        await tx.product.updateMany({ where: { id: l.productId, stock: { not: null } }, data: { stock: { decrement: l.quantity } } });
        if (l.variantId) {
          const r = await tx.productVariant.updateMany({ where: { id: l.variantId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
          if (r.count === 0) {
            // Either stock isn't tracked for this variant (null) or it just ran out.
            const v = await tx.productVariant.findUnique({ where: { id: l.variantId } });
            if (v && v.stock !== null) throw new Blocked(`Only ${v.stock} of \u201c${l.name} (${l.variantName})\u201d left.`);
          }
        }
      }
      if (discount) {
        await tx.discount.update({ where: { id: discount.id }, data: { timesUsed: { increment: 1 } } });
        const after = await tx.discount.findUnique({ where: { id: discount.id } });
        if (after && after.usageLimit !== null && after.timesUsed > after.usageLimit) throw new Blocked(BAD_CODE);
      }
      const shopper = input.shopper;
      const customer = await upsertCustomer(tx, { workspaceId: addr.workspaceId, projectId: addr.projectId, name: shopper.name, phone: shopper.phone, email: shopper.email });
      return tx.order.create({
        data: {
          workspaceId: addr.workspaceId, projectId: addr.projectId, reference: orderReference(), checkoutId: input.checkoutId,
          currency: totals.currency, subtotalMinor: totals.subtotal.amountMinor, deliveryMinor: totals.delivery.amountMinor,
          taxMinor: totals.taxes.reduce((s, t) => s + t.amount.amountMinor, 0n), totalMinor: totals.total.amountMinor,
          totalsJson: toJson(totals), shopperJson: input.shopper,
          customerId: customer.id, discountMinor: totals.discount?.amount.amountMinor ?? 0n, discountCode: discount?.code ?? null,
          stockHeldUntil: new Date(Date.now() + settings.stockHoldMinutes * 60_000),
          items: { create: lines.map((l) => ({ workspaceId: addr.workspaceId, productId: l.productId, variantId: l.variantId, variantName: l.variantName, nameSnapshot: l.name, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity })) },
        },
      });
    });
    return this.summary(order.id);
  }

  /**
   * The full breakdown for a basket before any order exists (checkout screen), using the same
   * rules as createOrder. Holds no stock and writes nothing.
   */
  async quote(host: string, input: QuoteInput) {
    const addr = await findPublicSite(host);
    const settings = await systemDb.storeSettings.findUnique({ where: { projectId: addr.projectId } });
    if (!settings?.checkoutEnabled) throw new Blocked("This shop isn't taking online payments yet. Contact the shop on WhatsApp.");
    if (settings.checkoutPaused) throw new Blocked("Checkout is paused for a moment. Contact the shop on WhatsApp to order.");
    const lines = await buildLines(systemDb, addr.projectId, input.items);
    const discount = await findDiscount(systemDb, addr.projectId, input.discountCode);
    let totals;
    try {
      totals = computeTotals(lines, settings.deliveryChargeMinor, settings.taxRulesJson as unknown as TaxRule[], discount ? asDiscountInput(discount) : null);
    } catch (e) {
      throw new Blocked((e as Error).message);
    }
    return toJson({ totals, items: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, variantName: l.variantName, name: l.name, quantity: l.quantity, unitPriceMinor: l.unitPriceMinor })) });
  }

  /** What the shopper sees on the status page: pending, confirmed or unsuccessful (PAY-05). */
  async summary(orderId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new NotFound("That order");
    const o = await systemDb.order.findUnique({
      where: { id: orderId },
      include: { items: true, attempts: { orderBy: { attemptNo: "desc" }, take: 1 }, project: { select: { address: { select: { subdomain: true } } } } },
    });
    if (!o) throw new NotFound("That order");
    return toJson({
      id: o.id, reference: o.reference, paymentState: o.paymentState, totals: o.totalsJson,
      // Lets the status page tell "declined" from "timed out", and link back to the shop.
      lastAttempt: o.attempts[0] ? { state: o.attempts[0].state, expiresAt: o.attempts[0].expiresAt } : null,
      site: o.project.address?.subdomain ?? null,
      items: o.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity, unitPriceMinor: i.unitPriceMinor })),
    });
  }
}
