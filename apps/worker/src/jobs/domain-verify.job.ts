import type { Job } from "bullmq";
import { resolveTxt } from "node:dns/promises";
import { systemDb } from "@krepton/db";

/** Checks the TXT record proving domain ownership (DOM-01). Certificates are issued by the CDN (DOM-02). */
export async function domainVerifyJob(job: Job<{ domainId: string }>) {
  const d = await systemDb.domain.findUniqueOrThrow({ where: { id: job.data.domainId } });
  let records: string[][] = [];
  try {
    records = await resolveTxt(`_krepton.${d.hostname}`);
  } catch {
    records = [];
  }
  const ok = records.some((r) => r.join("") === d.verificationToken);
  await systemDb.domain.update({
    where: { id: d.id },
    data: ok ? { state: "active", verifiedAt: new Date(), certStatus: "requested" } : { state: "pending" },
  });
  if (!ok && job.attemptsMade < 20) throw new Error("TXT record not found yet"); // BullMQ retries with back-off
  return { verified: ok };
}
