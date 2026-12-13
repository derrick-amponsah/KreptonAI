import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit, cancelTarget } from "@krepton/domain";
import { Blocked, Conflict } from "@krepton/shared";
import { QueueService } from "../../common/queue.service";
import type { RequestContext } from "../../common/request-context";
import { PrepublishChecksService } from "../preview/prepublish-checks.service";

const SUBDOMAIN = /^[a-z0-9](?:[a-z0-9-]{1,40}[a-z0-9])$/;

@Injectable()
export class PublishingService {
  constructor(private readonly checks: PrepublishChecksService, private readonly queues: QueueService) {}

  /** Reserves the hosted address; refuses one another business holds (PUB-02). */
  claimAddress(ctx: RequestContext, projectId: string, subdomain: string) {
    if (!SUBDOMAIN.test(subdomain)) throw new Blocked("Use 3 to 42 lowercase letters, numbers or dashes.");
    return withTenant(ctx, async (tx) => {
      const existing = await tx.siteAddress.findUnique({ where: { projectId } });
      try {
        return existing
          ? await tx.siteAddress.update({ where: { projectId }, data: { subdomain } })
          : await tx.siteAddress.create({ data: { workspaceId: ctx.workspaceId, projectId, subdomain } });
      } catch {
        throw new Conflict("That address is taken. Try another.");
      }
    });
  }

  /**
   * Starts a publish (KRE-PUB-01): runs blocking checks, creates release N+1 in "building"
   * and queues the build. The live pointer changes only after the edge confirms (PUB-03).
   */
  async publish(ctx: RequestContext, projectId: string) {
    const failed = (await this.checks.run(ctx, projectId)).filter((c) => c.blocking && c.status !== "passed");
    if (failed.length) throw new Blocked(`Fix ${failed.length} item(s) before publishing: ${failed.map((c) => c.label).join(", ")}.`);
    const release = await withTenant(ctx, async (tx) => {
      const addr = await tx.siteAddress.findUnique({ where: { projectId } });
      if (!addr) throw new Blocked("Choose your site address first.");
      const last = await tx.release.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
      const version = (last?.version ?? 0) + 1;
      const r = await tx.release.create({ data: { workspaceId: ctx.workspaceId, projectId, version, snapshotKey: `releases/${projectId}/v${version}/`, releasedBy: ctx.userId } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "site.publish_started", targetType: "release", targetId: r.id, detail: { version } });
      return r;
    });
    await this.queues.add("publish", "build", { ...ctx, projectId, releaseId: release.id }, `build:${release.id}`);
    return { releaseId: release.id, version: release.version, status: "building" };
  }

  /** Status for the dashboard: "Live" only when the edge confirmed (served == target). */
  status(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const addr = await tx.siteAddress.findUnique({ where: { projectId } });
      const latest = await tx.release.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
      return { address: addr, latestRelease: latest, isLive: !!addr?.servedReleaseId && addr.servedReleaseId === addr.targetReleaseId && addr.publishState === "live" };
    });
  }

  retry(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const addr = await tx.siteAddress.findUniqueOrThrow({ where: { projectId } });
      await tx.outboxEvent.updateMany({ where: { aggregateId: projectId, deliveredAt: null }, data: { attempts: 0, nextAttemptAt: new Date() } });
      await tx.siteAddress.update({ where: { projectId }, data: { publishState: "propagating" } });
      return { retrying: addr.targetReleaseId };
    });
  }

  cancel(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      await cancelTarget(tx, projectId);
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "site.publish_cancelled", targetType: "project", targetId: projectId });
      return { ok: true };
    });
  }
}
