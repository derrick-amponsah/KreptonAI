import { Injectable } from "@nestjs/common";
import { systemDb, withTenant } from "@krepton/db";
import { audit, cancelTarget, setTargetRelease } from "@krepton/domain";
import { Blocked, Conflict, NotFound } from "@krepton/shared";
import { env } from "../../config/env";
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
      // Stamp the draft changes this release carries and give it a short summary.
      const changes = await tx.draftChange.findMany({ where: { projectId, releaseId: null }, orderBy: { createdAt: "asc" } });
      if (changes.length) await tx.draftChange.updateMany({ where: { id: { in: changes.map((c) => c.id) } }, data: { releaseId: r.id } });
      const first = changes[0]?.summary;
      const summary = !first ? "Published" : changes.length > 1 ? `${first} and ${changes.length - 1} more` : first;
      await tx.release.update({ where: { id: r.id }, data: { summary } });
      return r;
    });
    await this.queues.add("publish", "build", { ...ctx, projectId, releaseId: release.id }, `build:${release.id}`);
    return { releaseId: release.id, version: release.version, status: "building" };
  }

  /** Is this hosted address free for this project? Its own address counts as available. */
  addressAvailable(ctx: RequestContext, projectId: string, subdomain: string) {
    const sub = (subdomain ?? "").trim().toLowerCase();
    if (!SUBDOMAIN.test(sub)) return Promise.resolve({ available: false, reason: "Use 3 to 42 lowercase letters, numbers or dashes." });
    // systemDb: row-level security hides other businesses' addresses, but uniqueness is global. Only a boolean leaves.
    return systemDb.siteAddress.findUnique({ where: { subdomain: sub } }).then((holder) =>
      holder && holder.projectId !== projectId ? { available: false, reason: "That address is taken. Try another." } : { available: true },
    );
  }

  /**
   * Puts an earlier release back live using the normal pointer mechanism: set the target and queue the edge
   * update in one transaction; "live" shows only after the edge confirms (PUB-03).
   */
  restore(ctx: RequestContext, projectId: string, releaseId: string) {
    return withTenant(ctx, async (tx) => {
      const release = await tx.release.findFirst({ where: { id: releaseId, projectId } });
      if (!release || !["live", "superseded"].includes(release.state) || !release.snapshotKey) throw new NotFound("That version can't be restored.");
      const addr = await tx.siteAddress.findUnique({ where: { projectId } });
      if (!addr) throw new Blocked("Choose your site address first.");
      if (addr.servedReleaseId === releaseId && addr.publishState === "live") throw new Conflict("That version is already live.");
      const domains = await tx.domain.findMany({ where: { projectId, state: "active" } });
      const hostnames = [`${addr.subdomain}.${env.HOSTED_DOMAIN}`, ...domains.map((d) => d.hostname)];
      await setTargetRelease(tx, { workspaceId: ctx.workspaceId, projectId, releaseId, hostnames });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "site.restored", targetType: "release", targetId: releaseId, detail: { version: release.version } });
      return { releaseId, version: release.version, status: "propagating" };
    });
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
