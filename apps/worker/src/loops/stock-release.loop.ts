import { systemDb } from "@krepton/db";
import { every } from "./every";

/**
 * Releases held stock for orders whose payment failed or whose hold expired with no live attempt.
 * A late success can still reinstate the order if stock remains (PAY-08).
 */
export function startStockRelease() {
  every(60_000, "stock-release", async () => {
    const expired = await systemDb.order.findMany({
      where: { paymentState: { in: ["pending", "failed"] }, fulfilmentState: "new", stockHeldUntil: { lte: new Date() } },
      include: { items: true, attempts: true },
      take: 50,
    });
    for (const o of expired) {
      if (o.attempts.some((a) => a.state === "initiated" || a.state === "pending")) continue;
      await systemDb.$transaction(async (tx) => {
        for (const it of o.items) {
          await tx.product.updateMany({ where: { id: it.productId, stock: { not: null } }, data: { stock: { increment: it.quantity } } });
          // Variants with tracked stock give it back too.
          if (it.variantId) {
            await tx.productVariant.updateMany({ where: { id: it.variantId, stock: { not: null } }, data: { stock: { increment: it.quantity } } });
          }
        }
        await tx.order.update({ where: { id: o.id }, data: { fulfilmentState: "cancelled", stockHeldUntil: null } });
      });
    }
  });
}
