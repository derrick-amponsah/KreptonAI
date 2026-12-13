import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { systemDb, withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { NotFound } from "@krepton/shared";
import { sign, verify } from "../../common/signing";
import { env } from "../../config/env";
import type { RequestContext } from "../../common/request-context";

const TTL = 60 * 60 * 24 * 7;

/**
 * Reviewer preview links: signed tokens for one project that expire and can be revoked (PRE-06).
 * Revocation is an audit entry checked on every view; the page is served with noindex.
 */
@Injectable()
export class PreviewLinksService {
  create(ctx: RequestContext, projectId: string) {
    const linkId = randomUUID();
    const token = sign({ pid: projectId, wid: ctx.workspaceId, lid: linkId }, env.PREVIEW_TOKEN_SECRET, TTL);
    return withTenant(ctx, async (tx) => {
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "preview_link.created", targetType: "preview_link", targetId: linkId });
      return { url: `${env.WEB_PUBLIC_URL}/review/${token}`, expiresInDays: 7, linkId };
    });
  }

  revoke(ctx: RequestContext, projectId: string, linkId: string) {
    return withTenant(ctx, (tx) => audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "preview_link.revoked", targetType: "preview_link", targetId: linkId }));
  }

  /** Public read of draft pages for a valid, unrevoked token. */
  async resolve(token: string) {
    const t = verify<{ pid: string; wid: string; lid: string }>(token, env.PREVIEW_TOKEN_SECRET);
    if (!t) throw new NotFound("That preview link");
    const revoked = await systemDb.auditLog.findFirst({ where: { workspaceId: t.wid, action: "preview_link.revoked", targetId: t.lid } });
    if (revoked) throw new NotFound("That preview link");
    const pages = await systemDb.page.findMany({ where: { projectId: t.pid, workspaceId: t.wid }, orderBy: { navOrder: "asc" }, include: { sections: { orderBy: { position: "asc" } } } });
    return { pages, robots: "noindex, nofollow" };
  }
}
