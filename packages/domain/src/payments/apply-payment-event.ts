import { Prisma, systemDb } from "@krepton/db";
import type { ProviderEvent } from "./provider-port";
import { enqueueOutbox } from "../outbox/outbox";

export type ApplyResult = "paid" | "failed" | "pending" | "duplicate_event" | "duplicate_payment" | "late_success_reinstated" | "late_success_refund" | "unknown_reference";

/**
 * Applies a verified provider event exactly once (PAY-04, PAY-08).
 * - A repeated event hits the unique provider_event_id and changes nothing.
 * - Order status only moves forward: a paid order ignores later events.
 * - A second successful attempt on a paid order is marked duplicate for refund.
 */
export async function applyPaymentEvent(provider: string, e: ProviderEvent, signatureValid: boolean): Promise<ApplyResult> {
  return systemDb.$transaction(async (tx) => {
    const attempt = await tx.paymentAttempt.findUnique({ where: { providerReference: e.reference }, include: { order: true } });
    if (!attempt) return "unknown_reference";
    const order = attempt.order;

    try {
      await tx.paymentEvent.create({
        data: {
          workspaceId: order.workspaceId, orderId: order.id, attemptId: attempt.id, provider,
          providerEventId: e.providerEventId, providerReference: e.reference, status: e.status,
          amountMinor: e.amountMinor, signatureValid,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return "duplicate_event";
      throw err;
    }

    if (e.status === "pending") return "pending";

    if (e.status === "failed" || e.status === "expired") {
      if (attempt.state === "initiated" || attempt.state === "pending") {
        await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { state: e.status } });
      }
      if (order.paymentState === "pending") {
        const live = await tx.paymentAttempt.count({ where: { orderId: order.id, state: { in: ["initiated", "pending"] }, id: { not: attempt.id } } });
        if (live === 0) await tx.order.update({ where: { id: order.id }, data: { paymentState: "failed", stockHeldUntil: null } });
      }
      return "failed";
    }

    // succeeded
    if (e.amountMinor !== order.totalMinor || e.currency !== order.currency) {
      throw new Error(`Amount mismatch for ${order.reference}: refusing to mark paid`);
    }
    if (order.paymentState === "paid") {
      await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { state: "duplicate", refundState: "requested" } });
      return "duplicate_payment";
    }
    await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { state: "succeeded" } });
    if (order.fulfilmentState === "cancelled") {
      const restocked = await reinstateIfStock(tx, order.id);
      if (!restocked) {
        await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { refundState: "requested" } });
        return "late_success_refund";
      }
    }
    await tx.order.update({ where: { id: order.id }, data: { paymentState: "paid", fulfilmentState: "new" } });
    await enqueueOutbox(tx, {
      workspaceId: order.workspaceId, aggregateType: "order", aggregateId: order.id,
      eventType: "notify.order_paid", payload: { orderId: order.id },
    });
    return order.fulfilmentState === "cancelled" ? "late_success_reinstated" : "paid";
  });
}

async function reinstateIfStock(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const it of items) {
    const p = await tx.product.findUnique({ where: { id: it.productId } });
    if (!p || p.availability !== "available" || (p.stock !== null && p.stock < it.quantity)) return false;
  }
  for (const it of items) {
    await tx.product.updateMany({ where: { id: it.productId, stock: { not: null } }, data: { stock: { decrement: it.quantity } } });
  }
  return true;
}
