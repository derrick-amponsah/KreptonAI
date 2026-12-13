import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Blocked, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

@Injectable()
export class OrdersService {
  /** Orders list with search by reference and status tabs (KRE-ORD-01). */
  list(ctx: RequestContext, projectId: string, q: { search?: string; tab?: "pending" | "to_fulfil" | "fulfilled" }) {
    const where: Record<string, unknown> = { projectId };
    if (q.search) where.reference = { contains: q.search.toUpperCase() };
    if (q.tab === "pending") where.paymentState = "pending";
    if (q.tab === "to_fulfil") Object.assign(where, { paymentState: "paid", fulfilmentState: { in: ["new", "in_progress"] } });
    if (q.tab === "fulfilled") where.fulfilmentState = "fulfilled";
    return withTenant(ctx, async (tx) => toJson(await tx.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, include: { items: true } })));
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
}
