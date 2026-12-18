import { systemDb } from "@krepton/db";
import { confirmServedRelease, markPropagationFailed, nextOutboxAttempt, OUTBOX_MAX_ATTEMPTS } from "@krepton/domain";
import { edgeServes, removeHost, setHost } from "../edge/edge-kv-client";
import { notifyQueue } from "../queues";
import { every } from "./every";

/**
 * Delivers outbox events with retries and back-off (PUB-05).
 * For a host-map update, served_release_id is set only after the edge confirms.
 */
async function deliver(e: { id: bigint; eventType: string; payloadJson: unknown; workspaceId: string }) {
  const p = e.payloadJson as any;
  switch (e.eventType) {
    case "edge.host_map.set": {
      const release = await systemDb.release.findUniqueOrThrow({ where: { id: p.releaseId } });
      for (const host of p.hostnames as string[]) await setHost(host, { projectId: p.projectId, releaseId: p.releaseId, snapshotKey: release.snapshotKey });
      if (!(await edgeServes(p.hostnames[0], p.releaseId))) throw new Error("Edge not serving the new release yet");
      await systemDb.$transaction((tx) => confirmServedRelease(tx, p.projectId, p.releaseId));
      return;
    }
    case "edge.host_map.remove":
      await removeHost(`${p.subdomain}.${process.env.HOSTED_DOMAIN ?? "krepton.site"}`);
      return;
    case "notify.enquiry":
    case "notify.order_paid":
      await notifyQueue.add(e.eventType, { ...p, workspaceId: e.workspaceId }, { jobId: `outbox-${e.id}` });
      return;
  }
}

export function startOutboxRelay() {
  every(2000, "outbox", async () => {
    const due = await systemDb.outboxEvent.findMany({ where: { deliveredAt: null, nextAttemptAt: { lte: new Date() }, attempts: { lt: OUTBOX_MAX_ATTEMPTS } }, orderBy: { id: "asc" }, take: 20 });
    for (const e of due) {
      try {
        await deliver(e);
        await systemDb.outboxEvent.update({ where: { id: e.id }, data: { deliveredAt: new Date() } });
      } catch (err) {
        const attempts = e.attempts + 1;
        await systemDb.outboxEvent.update({ where: { id: e.id }, data: { attempts, nextAttemptAt: nextOutboxAttempt(attempts) } });
        if (attempts >= OUTBOX_MAX_ATTEMPTS && e.eventType === "edge.host_map.set") {
          await systemDb.$transaction((tx) => markPropagationFailed(tx, (e.payloadJson as any).projectId));
          console.error(`[ALERT] Publish for project ${(e.payloadJson as any).projectId} not confirmed by the edge; previous version still live.`);
        }
      }
    }
  });
}
