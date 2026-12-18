import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit, enqueueOutbox } from "@krepton/domain";
import { Blocked, normaliseTheme } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

@Injectable()
export class ProjectsService {
  /** Creates a project by purpose; the creator becomes its owner (KRE-SET-01). */
  create(ctx: RequestContext, input: { name: string; type: "landing" | "website" | "store" }) {
    return withTenant(ctx, async (tx) => {
      const p = await tx.project.create({ data: { workspaceId: ctx.workspaceId, ownerUserId: ctx.userId, name: input.name, type: input.type } });
      await tx.projectRoleGrant.create({ data: { workspaceId: ctx.workspaceId, projectId: p.id, userId: ctx.userId, role: "owner", grantedBy: ctx.userId } });
      if (input.type === "store") {
        await tx.storeSettings.create({ data: { workspaceId: ctx.workspaceId, projectId: p.id, currency: "GHS" } });
      }
      await audit(tx, { workspaceId: ctx.workspaceId, projectId: p.id, actorId: ctx.userId, action: "project.created", targetType: "project", targetId: p.id });
      return p;
    });
  }

  /** Dashboard list: visibility and unpublished changes (KRE-MGT-01). RLS limits it to assigned projects. */
  list(ctx: RequestContext) {
    return withTenant(ctx, (tx) =>
      tx.project.findMany({
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, type: true, status: true, hasUnpublished: true, address: { select: { subdomain: true, publishState: true, visibility: true } } },
      }),
    );
  }

  /** The site-wide design (colours, fonts, shape). Missing or old values come back complete and safe. */
  getTheme(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => normaliseTheme((await tx.project.findUniqueOrThrow({ where: { id: projectId }, select: { themeJson: true } })).themeJson));
  }

  setTheme(ctx: RequestContext, projectId: string, input: unknown) {
    const theme = normaliseTheme(input);
    return withTenant(ctx, async (tx) => {
      await tx.project.update({ where: { id: projectId }, data: { themeJson: theme as unknown as object, hasUnpublished: true } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "site.theme_changed", targetType: "project", targetId: projectId, detail: { preset: theme.preset } });
      return theme;
    });
  }

  get(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) => tx.project.findUniqueOrThrow({ where: { id: projectId }, include: { address: true, brief: true } }));
  }

  /** Takes the site offline after the publisher confirms its address; drafts and records stay (MGT-02). */
  takeOffline(ctx: RequestContext, projectId: string, confirmSubdomain: string) {
    return withTenant(ctx, async (tx) => {
      const addr = await tx.siteAddress.findUnique({ where: { projectId } });
      if (!addr || addr.subdomain !== confirmSubdomain) throw new Blocked("Type the site address exactly to confirm.");
      await tx.siteAddress.update({ where: { projectId }, data: { visibility: "offline" } });
      await tx.project.update({ where: { id: projectId }, data: { status: "offline" } });
      await enqueueOutbox(tx, { workspaceId: ctx.workspaceId, aggregateType: "site_address", aggregateId: projectId, eventType: "edge.host_map.remove", payload: { subdomain: addr.subdomain, projectId } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "site.taken_offline", targetType: "project", targetId: projectId });
      return { ok: true };
    });
  }
}
