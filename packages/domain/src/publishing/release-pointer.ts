import type { Tx } from "@krepton/db";
import { enqueueOutbox } from "../outbox/outbox";

/**
 * Step 3 of publishing (design review 9.1): record what the publisher asked for and
 * queue the edge update in one transaction. Visitors keep seeing served_release_id.
 */
export async function setTargetRelease(tx: Tx, a: { workspaceId: string; projectId: string; releaseId: string; hostnames: string[] }) {
  await tx.siteAddress.update({
    where: { projectId: a.projectId },
    data: { targetReleaseId: a.releaseId, publishState: "propagating", visibility: "public" },
  });
  await enqueueOutbox(tx, {
    workspaceId: a.workspaceId,
    aggregateType: "site_address",
    aggregateId: a.projectId,
    eventType: "edge.host_map.set",
    payload: { projectId: a.projectId, releaseId: a.releaseId, hostnames: a.hostnames },
  });
}

/** Step 6: only after the edge confirms does the site show as Live. */
export async function confirmServedRelease(tx: Tx, projectId: string, releaseId: string) {
  const addr = await tx.siteAddress.findUniqueOrThrow({ where: { projectId } });
  if (addr.targetReleaseId !== releaseId) return; // a newer publish or a cancel happened meanwhile
  const previous = addr.servedReleaseId;
  await tx.siteAddress.update({
    where: { projectId },
    data: { servedReleaseId: releaseId, publishState: "live", servedConfirmedAt: new Date() },
  });
  await tx.release.update({ where: { id: releaseId }, data: { state: "live" } });
  if (previous && previous !== releaseId) {
    await tx.release.update({ where: { id: previous }, data: { state: "superseded" } });
  }
  await tx.project.update({ where: { id: projectId }, data: { status: "live", hasUnpublished: false } });
}

/** Retries ran out: visitors still see the served version; the publisher can retry or cancel. */
export async function markPropagationFailed(tx: Tx, projectId: string) {
  await tx.siteAddress.update({ where: { projectId }, data: { publishState: "failed" } });
}

/** Cancel puts the target back to what visitors already see. */
export async function cancelTarget(tx: Tx, projectId: string) {
  const addr = await tx.siteAddress.findUniqueOrThrow({ where: { projectId } });
  await tx.siteAddress.update({
    where: { projectId },
    data: { targetReleaseId: addr.servedReleaseId, publishState: "live" },
  });
}
