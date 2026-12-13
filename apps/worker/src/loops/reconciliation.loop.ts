import { systemDb } from "@krepton/db";
import { applyPaymentEvent, nextCheckAt, paymentProvider } from "@krepton/domain";
import { every } from "./every";

/**
 * Asks the provider about pending attempts when no webhook arrived (PAY-06):
 * about 1, 5, 15 and 60 minutes, then hourly for up to 48 hours.
 */
export function startReconciliation() {
  every(30_000, "reconciliation", async () => {
    const due = await systemDb.paymentAttempt.findMany({ where: { state: { in: ["initiated", "pending"] }, nextCheckAt: { lte: new Date() } }, include: { order: { include: { project: { include: { storeSettings: true } } } } }, take: 50 });
    for (const a of due) {
      const provider = paymentProvider(a.order.project.storeSettings?.provider ?? undefined);
      const event = await provider.fetchStatus(a.providerReference);
      if (event && event.status !== "pending") {
        await applyPaymentEvent(provider.name, event, true);
        continue;
      }
      const next = nextCheckAt(a.checks + 1, a.createdAt);
      await systemDb.paymentAttempt.update({ where: { id: a.id }, data: next ? { checks: { increment: 1 }, nextCheckAt: next } : { state: "expired" } });
    }
  });
}
