import type { Job } from "bullmq";
import { resolveTxt } from "node:dns/promises";
import { systemDb } from "@krepton/db";

/** Checks the TXT record proving domain ownership (DOM-01). Certificates are issued by the CDN (DOM-02). */
export async function domainVerifyJob(job: Job<{ domainId: string }>) {
  const d = await systemDb.domain.findUniqueOrThrow({ where: { id: job.data.domainId } });
  // The name shown to owners is _krepton-verify.<host>; the older _krepton.<host> is still accepted.
  let ok = false;
  for (const name of [`_krepton-verify.${d.hostname}`, `_krepton.${d.hostname}`]) {
    let records: string[][] = [];
    try {
      records = await resolveTxt(name);
    } catch {
      records = [];
    }
    if (records.some((r) => r.join("") === d.verificationToken)) { ok = true; break; }
  }
  await systemDb.domain.update({
    where: { id: d.id },
    data: ok ? { state: "active", verifiedAt: new Date(), certStatus: "requested" } : { state: "pending" },
  });
  if (!ok && job.attemptsMade < 20) throw new Error("TXT record not found yet"); // BullMQ retries with back-off
  return { verified: ok };
}
