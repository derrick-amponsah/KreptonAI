import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { systemDb } from "@krepton/db";
import { paymentProvider } from "@krepton/domain";
import { Blocked, Conflict, NotFound } from "@krepton/shared";

const ATTEMPT_MINUTES = 10;

@Injectable()
export class PaymentsService {
  /**
   * Starts a mobile money charge (KRE-SHP-03, PAY-07).
   * One live attempt per order: a new attempt is allowed only after the provider
   * reported the previous one failed or expired. Each attempt has a unique idempotency key.
   */
  async startAttempt(orderId: string, i: { phone: string; network: "mtn" | "telecel" | "airteltigo" }) {
    const order = await systemDb.order.findUnique({ where: { id: orderId }, include: { attempts: { orderBy: { attemptNo: "desc" } } } });
    if (!order) throw new NotFound("That order");
    if (order.paymentState === "paid") throw new Conflict("This order is already paid.");
    const live = order.attempts.find((a) => a.state === "initiated" || a.state === "pending");
    if (live) return { attemptId: live.id, status: "pending", message: "Approve the prompt on your phone." };

    const settings = await systemDb.storeSettings.findUniqueOrThrow({ where: { projectId: order.projectId } });
    if (!settings.providerAccountRef) throw new Blocked("This shop can't take payments yet.");
    const attemptNo = (order.attempts[0]?.attemptNo ?? 0) + 1;
    const attempt = await systemDb.paymentAttempt.create({
      data: {
        workspaceId: order.workspaceId, orderId, attemptNo, idempotencyKey: randomUUID(),
        providerReference: `${order.reference}-${attemptNo}`, expiresAt: new Date(Date.now() + ATTEMPT_MINUTES * 60_000),
        nextCheckAt: new Date(Date.now() + 60_000),
      },
    });
    if (order.paymentState === "failed") await systemDb.order.update({ where: { id: orderId }, data: { paymentState: "pending" } });

    const provider = paymentProvider(settings.provider ?? undefined);
    const r = await provider.startCharge({
      reference: attempt.providerReference, idempotencyKey: attempt.idempotencyKey, amountMinor: order.totalMinor, currency: order.currency,
      mobileMoney: { phone: i.phone, network: i.network }, merchantAccountRef: settings.providerAccountRef,
    });
    await systemDb.paymentAttempt.update({ where: { id: attempt.id }, data: { state: r.status === "failed" ? "failed" : "pending" } });
    return { attemptId: attempt.id, status: r.status === "failed" ? "failed" : "pending", message: r.displayText ?? "Approve the prompt on your phone and enter your PIN." };
  }
}
