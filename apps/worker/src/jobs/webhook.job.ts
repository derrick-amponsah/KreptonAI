import type { Job } from "bullmq";
import { applyPaymentEvent, type ProviderEvent } from "@krepton/domain";

type Data = { provider: string; event: Omit<ProviderEvent, "amountMinor"> & { amountMinor: string } };

/** Applies a verified provider webhook exactly once (PAY-04). */
export async function webhookJob(job: Job<Data>) {
  const result = await applyPaymentEvent(job.data.provider, { ...job.data.event, amountMinor: BigInt(job.data.event.amountMinor) }, true);
  if (result === "unknown_reference") throw new Error(`Unknown payment reference ${job.data.event.reference}`);
  return { result };
}
