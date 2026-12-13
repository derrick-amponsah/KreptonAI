import { Injectable } from "@nestjs/common";
import { systemDb } from "@krepton/db";
import { Blocked, NotFound, computeTotals, type Currency, type TaxRule } from "@krepton/shared";
import { findPublicSite } from "../../common/public-site";
import type { CheckoutInput, QuoteInput } from "./checkout.schema";
import { orderReference } from "./order-reference";

/** Serialises Totals (bigint) for JSON storage and responses. */
const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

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
      const products = await tx.product.findMany({ where: { id: { in: input.items.map((i) => i.productId) }, projectId: addr.projectId, state: "published" } });
      const lines = input.items.map((i) => {
        const p = products.find((x) => x.id === i.productId);
        if (!p || p.availability !== "available") throw new Blocked("An item in your basket is no longer available.");
        if (p.stock !== null && p.stock < i.quantity) throw new Blocked(`Only ${p.stock} of “${p.name}” left.`);
        return { productId: p.id, name: p.name, unitPriceMinor: p.priceMinor, currency: p.currency as Currency, quantity: i.quantity };
      });
      const totals = computeTotals(lines, settings.deliveryChargeMinor, settings.taxRulesJson as unknown as TaxRule[]);
      for (const l of lines) {
        await tx.product.updateMany({ where: { id: l.productId, stock: { not: null } }, data: { stock: { decrement: l.quantity } } });
      }
      return tx.order.create({
        data: {
          workspaceId: addr.workspaceId, projectId: addr.projectId, reference: orderReference(), checkoutId: input.checkoutId,
          currency: totals.currency, subtotalMinor: totals.subtotal.amountMinor, deliveryMinor: totals.delivery.amountMinor,
          taxMinor: totals.taxes.reduce((s, t) => s + t.amount.amountMinor, 0n), totalMinor: totals.total.amountMinor,
          totalsJson: toJson(totals), shopperJson: input.shopper,
          stockHeldUntil: new Date(Date.now() + settings.stockHoldMinutes * 60_000),
          items: { create: lines.map((l) => ({ workspaceId: addr.workspaceId, productId: l.productId, nameSnapshot: l.name, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity })) },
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
    const products = await systemDb.product.findMany({ where: { id: { in: input.items.map((i) => i.productId) }, projectId: addr.projectId, state: "published" } });
    const lines = input.items.map((i) => {
      const p = products.find((x) => x.id === i.productId);
      if (!p || p.availability !== "available") throw new Blocked("An item in your basket is no longer available.");
      if (p.stock !== null && p.stock < i.quantity) throw new Blocked(`Only ${p.stock} of “${p.name}” left.`);
      return { productId: p.id, name: p.name, unitPriceMinor: p.priceMinor, currency: p.currency as Currency, quantity: i.quantity };
    });
    let totals;
    try {
      totals = computeTotals(lines, settings.deliveryChargeMinor, settings.taxRulesJson as unknown as TaxRule[]);
    } catch (e) {
      throw new Blocked((e as Error).message);
    }
    return toJson({ totals, items: lines.map((l) => ({ productId: l.productId, name: l.name, quantity: l.quantity, unitPriceMinor: l.unitPriceMinor })) });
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
