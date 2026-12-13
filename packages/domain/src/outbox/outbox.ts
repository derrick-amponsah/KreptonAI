import type { Tx } from "@krepton/db";

export type OutboxEventType = "edge.host_map.set" | "edge.host_map.remove" | "notify.enquiry" | "notify.order_paid";

/**
 * Writes an event in the SAME transaction as the change that caused it,
 * so the event can never be lost or sent for a change that rolled back (PUB-05).
 */
export async function enqueueOutbox(
  tx: Tx,
  e: { workspaceId: string; aggregateType: string; aggregateId: string; eventType: OutboxEventType; payload: object },
): Promise<void> {
  await tx.outboxEvent.create({
    data: {
      workspaceId: e.workspaceId,
      aggregateType: e.aggregateType,
      aggregateId: e.aggregateId,
      eventType: e.eventType,
      payloadJson: e.payload,
    },
  });
}

/** Exponential back-off for outbox retries: 5s, 10s, 20s ... capped at 10 minutes. */
export function nextOutboxAttempt(attempts: number, now = new Date()): Date {
  const seconds = Math.min(600, 5 * 2 ** attempts);
  return new Date(now.getTime() + seconds * 1000);
}

export const OUTBOX_MAX_ATTEMPTS = 12;
