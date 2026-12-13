import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { Conflict } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { findBrokenLinks } from "./broken-links";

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
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      return page;
    });
  }

  rename(ctx: RequestContext, projectId: string, pageId: string, title: string) {
    return withTenant(ctx, async (tx) => {
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      return tx.page.update({ where: { id: pageId }, data: { title, navLabel: title } });
    });
  }

  /** Removes a page and reports links elsewhere that now point nowhere (EDT-03). */
  remove(ctx: RequestContext, projectId: string, pageId: string) {
    return withTenant(ctx, async (tx) => {
      const page = await tx.page.delete({ where: { id: pageId } });
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      const pages = await tx.page.findMany({ where: { projectId }, include: { sections: true } });
      return { removed: page.slug, brokenLinks: findBrokenLinks(pages) };
    });
  }
}
