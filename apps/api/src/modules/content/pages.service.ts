import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Blocked, Conflict } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { findBrokenLinks } from "./broken-links";
import { recordChange } from "./draft-changes";

@Injectable()
export class PagesService {
  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) =>
      tx.page.findMany({ where: { projectId }, orderBy: { navOrder: "asc" }, include: { sections: { orderBy: { position: "asc" }, include: { claims: { where: { status: "unverified" } } } } } }),
    );
  }

  /** Add a page; navigation order is appended (KRE-EDT-01). Drafts never touch the live site. */
  add(ctx: RequestContext, projectId: string, input: { title: string; slug: string }) {
    return withTenant(ctx, async (tx) => {
      const clash = await tx.page.findUnique({ where: { projectId_slug: { projectId, slug: input.slug } } });
      if (clash) throw new Conflict("A page with that address already exists. Choose another.");
      const count = await tx.page.count({ where: { projectId } });
      const page = await tx.page.create({ data: { workspaceId: ctx.workspaceId, projectId, title: input.title, slug: input.slug, navLabel: input.title, navOrder: count } });
      await recordChange(tx, ctx, projectId, { area: input.title, summary: "Page added" });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "page.added", targetType: "page", targetId: page.id, detail: { slug: input.slug } });
      return page;
    });
  }

  rename(ctx: RequestContext, projectId: string, pageId: string, title: string) {
    return withTenant(ctx, async (tx) => {
      const old = await tx.page.findFirst({ where: { id: pageId, projectId } });
      const page = await tx.page.update({ where: { id: pageId }, data: { title, navLabel: title } });
      await recordChange(tx, ctx, projectId, { area: title, summary: "Page renamed", beforeText: old?.title ?? null, afterText: title });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "page.renamed", targetType: "page", targetId: pageId });
      return page;
    });
  }

  /** Removes a page and reports links elsewhere that now point nowhere (EDT-03). */
  remove(ctx: RequestContext, projectId: string, pageId: string) {
    return withTenant(ctx, async (tx) => {
      const page = await tx.page.delete({ where: { id: pageId } });
      await recordChange(tx, ctx, projectId, { area: page.title, summary: "Page deleted" });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "page.deleted", targetType: "page", targetId: pageId, detail: { slug: page.slug } });
      const pages = await tx.page.findMany({ where: { projectId }, include: { sections: true } });
      return { removed: page.slug, brokenLinks: findBrokenLinks(pages) };
    });
  }

  /** Sets navOrder 0..n from the given order; must list exactly the project's pages. */
  reorder(ctx: RequestContext, projectId: string, pageIds: string[]) {
    return withTenant(ctx, async (tx) => {
      const pages = await tx.page.findMany({ where: { projectId }, select: { id: true } });
      const have = new Set(pages.map((p) => p.id));
      if (pageIds.length !== have.size || new Set(pageIds).size !== have.size || pageIds.some((id) => !have.has(id))) {
        throw new Blocked("List every page of this site exactly once.");
      }
      for (let i = 0; i < pageIds.length; i++) await tx.page.update({ where: { id: pageIds[i]! }, data: { navOrder: i } });
      await recordChange(tx, ctx, projectId, { area: "Pages", summary: "Page order changed" });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "page.reordered", targetType: "project", targetId: projectId });
      return { pages: pageIds.map((id, navOrder) => ({ id, navOrder })) };
    });
  }
}
