import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { randomUUID } from "node:crypto";
import { Blocked, NotFound, computeTotals, type Currency, type TaxRule } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { orderReference } from "../checkout/order-reference";
import { upsertCustomer } from "../customers/upsert-customer";
import type { BulkFulfilInput, ManualOrderInput } from "./orders.schema";

const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

@Injectable()
export class OrdersService {
  /** Orders list with search by reference and status tabs (KRE-ORD-01). */
  list(ctx: RequestContext, projectId: string, q: { search?: string; tab?: "pending" | "to_fulfil" | "fulfilled" | "cancelled"; since?: string; take?: number }) {
    const where: Record<string, unknown> = { projectId };
    if (q.search) where.reference = { contains: q.search.toUpperCase() };
    if (q.tab === "pending") where.paymentState = "pending";
    if (q.tab === "to_fulfil") Object.assign(where, { paymentState: "paid", fulfilmentState: { in: ["new", "in_progress"] } });
    if (q.tab === "fulfilled") where.fulfilmentState = "fulfilled";
    if (q.tab === "cancelled") where.fulfilmentState = "cancelled";
    const since = q.since ? new Date(q.since) : null;
    if (since && !Number.isNaN(since.getTime())) where.createdAt = { gte: since };
    const take = Math.min(500, Math.max(1, Math.floor(Number(q.take)) || 100));
    return withTenant(ctx, async (tx) => toJson(await tx.order.findMany({ where, orderBy: { createdAt: "desc" }, take, include: { items: true } })));
  }

  get(ctx: RequestContext, orderId: string) {
    return withTenant(ctx, async (tx) => {
      const o = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, attempts: { select: { providerReference: true, state: true, refundState: true } } } });
      if (!o) throw new NotFound("That order");
      return toJson(o);
    });
  }

  /** Fulfilment is only possible once payment is confirmed by the provider (ORD-02). */
  setFulfilment(ctx: RequestContext, projectId: string, orderId: string, state: "in_progress" | "fulfilled") {
    return withTenant(ctx, async (tx) => {
      const o = await tx.order.findUnique({ where: { id: orderId } });
      if (!o) throw new NotFound("That order");
      if (o.paymentState !== "paid") throw new Blocked("This order isn't paid yet. You can fulfil it once the payment is confirmed.");
      const updated = await tx.order.update({ where: { id: orderId }, data: { fulfilmentState: state } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: `order.${state}`, targetType: "order", targetId: orderId });
      return toJson(updated);
    });
  }

  /** An order the owner took by phone or WhatsApp. Same pricing rules as online checkout. */
  create(ctx: RequestContext, projectId: string, input: ManualOrderInput) {
    return withTenant(ctx, async (tx) => {
      const settings = await tx.storeSettings.findUnique({ where: { projectId } });
      const products = await tx.product.findMany({ where: { id: { in: input.items.map((i) => i.productId) }, projectId } });
      const variants = await tx.productVariant.findMany({ where: { id: { in: input.items.flatMap((i) => (i.variantId ? [i.variantId] : [])) }, projectId } });
      const lines = input.items.map((i) => {
        const p = products.find((x) => x.id === i.productId);
        if (!p) throw new Blocked("One of the products wasn't found.");
        const v = i.variantId ? variants.find((x) => x.id === i.variantId && x.productId === p.id) : undefined;
        if (i.variantId && !v) throw new Blocked(`That option for “${p.name}” wasn't found.`);
        const stock = v ? v.stock : p.stock;
        if (stock !== null && stock < i.quantity) throw new Blocked(`Only ${stock} of “${p.name}${v ? ` (${v.name})` : ""}” left.`);
        return {
          productId: p.id, name: p.name, unitPriceMinor: p.priceMinor + (v?.priceDeltaMinor ?? 0n), currency: p.currency as Currency,
          quantity: i.quantity, variantId: v?.id, variantName: v?.name,
        };
      });
      let totals;
      try {
        totals = computeTotals(lines, settings?.deliveryChargeMinor ?? 0n, (settings?.taxRulesJson ?? []) as unknown as TaxRule[]);
      } catch (e) {
        throw new Blocked((e as Error).message);
      }
      for (const l of lines) {
        if (l.variantId) await tx.productVariant.updateMany({ where: { id: l.variantId, stock: { not: null } }, data: { stock: { decrement: l.quantity } } });
        else await tx.product.updateMany({ where: { id: l.productId, stock: { not: null } }, data: { stock: { decrement: l.quantity } } });
      }
      const customer = await upsertCustomer(tx, { workspaceId: ctx.workspaceId, projectId, name: input.shopper.name, phone: input.shopper.phone, email: input.shopper.email });
      const order = await tx.order.create({
        data: {
          workspaceId: ctx.workspaceId, projectId, reference: orderReference(), checkoutId: `manual-${randomUUID()}`, source: "manual", customerId: customer.id,
          currency: totals.currency, subtotalMinor: totals.subtotal.amountMinor, deliveryMinor: totals.delivery.amountMinor,
          taxMinor: totals.taxes.reduce((s, t) => s + t.amount.amountMinor, 0n), totalMinor: totals.total.amountMinor,
          totalsJson: toJson(totals), shopperJson: { name: input.shopper.name, phone: input.shopper.phone, email: input.shopper.email, address: input.shopper.address, note: input.note },
          paymentState: input.paid ? "paid" : "pending",
          items: { create: lines.map((l) => ({ workspaceId: ctx.workspaceId, productId: l.productId, nameSnapshot: l.name, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity, variantId: l.variantId, variantName: l.variantName })) },
        },
        include: { items: true },
      });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "order.created_manual", targetType: "order", targetId: order.id, detail: { reference: order.reference, paid: input.paid } });
      return toJson(order);
    });
  }

  /** Applies the setFulfilment rules to many orders: paid first, except cancelling an unpaid one. */
  bulkFulfil(ctx: RequestContext, projectId: string, input: BulkFulfilInput) {
    return withTenant(ctx, async (tx) => {
      const ids = [...new Set(input.orderIds)];
      const orders = await tx.order.findMany({ where: { id: { in: ids }, projectId } });
      const updated: string[] = [];
      const skipped: { id: string; reason: string }[] = [];
      for (const id of ids) {
        const o = orders.find((x) => x.id === id);
        if (!o) { skipped.push({ id, reason: "Order not found." }); continue; }
        if (o.fulfilmentState === input.state) { skipped.push({ id, reason: "Already in that state." }); continue; }
        if (o.paymentState !== "paid" && input.state !== "cancelled") { skipped.push({ id, reason: "Not paid yet." }); continue; }
        if (o.fulfilmentState === "cancelled") { skipped.push({ id, reason: "This order was cancelled." }); continue; }
        await tx.order.update({ where: { id }, data: { fulfilmentState: input.state } });
        await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: `order.${input.state}`, targetType: "order", targetId: id });
        updated.push(id);
      }
      return { updated, skipped };
    });
  }
}
