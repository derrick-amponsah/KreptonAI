import { describe, expect, it } from "vitest";
import { systemDb } from "@krepton/db";
import { applyPaymentEvent } from "@krepton/domain";
import { pendingOrder, twoTenants } from "./helpers/fixtures";

// PAY-04, PAY-08, FAIL-01: duplicate and late webhooks.
describe("applying provider events", () => {
  it("marks the order paid once even if the provider confirms twice", async () => {
    const { a } = await twoTenants();
    const { order, attempt } = await pendingOrder(a);
    const evt = { providerEventId: `evt-${attempt.id}`, reference: attempt.providerReference, status: "succeeded" as const, amountMinor: order.totalMinor, currency: "GHS" };
    expect(await applyPaymentEvent("test", evt, true)).toBe("paid");
    expect(await applyPaymentEvent("test", evt, true)).toBe("duplicate_event");
    expect(await systemDb.paymentEvent.count({ where: { orderId: order.id } })).toBe(1);
    expect((await systemDb.order.findUniqueOrThrow({ where: { id: order.id } })).paymentState).toBe("paid");
  });

  it("refuses to mark paid when the amount doesn't match", async () => {
    const { a } = await twoTenants();
    const { attempt } = await pendingOrder(a);
    await expect(applyPaymentEvent("test", { providerEventId: `bad-${attempt.id}`, reference: attempt.providerReference, status: "succeeded", amountMinor: 1n, currency: "GHS" }, true)).rejects.toThrow(/Amount mismatch/);
  });

  it("flags a second successful attempt on a paid order as a duplicate for refund", async () => {
    const { a } = await twoTenants();
    const { order, attempt } = await pendingOrder(a);
    await applyPaymentEvent("test", { providerEventId: `ok-${attempt.id}`, reference: attempt.providerReference, status: "succeeded", amountMinor: order.totalMinor, currency: "GHS" }, true);
    const second = await systemDb.paymentAttempt.create({ data: { workspaceId: a.workspaceId, orderId: order.id, attemptNo: 2, idempotencyKey: `k-${order.id}`, providerReference: `${order.reference}-2`, expiresAt: new Date(), state: "pending" } });
    const r = await applyPaymentEvent("test", { providerEventId: `ok2-${second.id}`, reference: second.providerReference, status: "succeeded", amountMinor: order.totalMinor, currency: "GHS" }, true);
    expect(r).toBe("duplicate_payment");
    expect((await systemDb.paymentAttempt.findUniqueOrThrow({ where: { id: second.id } })).refundState).toBe("requested");
  });
});
