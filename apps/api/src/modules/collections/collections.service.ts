import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Conflict, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

const shape = (c: { id: string; name: string; _count: { products: number } }) => ({ id: c.id, name: c.name, productCount: c._count.products });

@Injectable()
export class CollectionsService {
  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const rows = await tx.collection.findMany({ where: { projectId }, orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
      return rows.map(shape);
    });
  }

  create(ctx: RequestContext, projectId: string, name: string) {
    return withTenant(ctx, async (tx) => {
      if (await tx.collection.findFirst({ where: { projectId, name } })) throw new Conflict("You already have a collection with that name.");
      const c = await tx.collection.create({ data: { workspaceId: ctx.workspaceId, projectId, name }, include: { _count: { select: { products: true } } } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "collection.created", targetType: "collection", targetId: c.id });
      return shape(c);
    });
  }

  rename(ctx: RequestContext, projectId: string, collectionId: string, name: string) {
    return withTenant(ctx, async (tx) => {
      const current = await tx.collection.findFirst({ where: { id: collectionId, projectId } });
      if (!current) throw new NotFound("That collection");
      const clash = await tx.collection.findFirst({ where: { projectId, name, id: { not: collectionId } } });
      if (clash) throw new Conflict("You already have a collection with that name.");
      const c = await tx.collection.update({ where: { id: collectionId }, data: { name }, include: { _count: { select: { products: true } } } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "collection.renamed", targetType: "collection", targetId: c.id });
      return shape(c);
    });
  }

  remove(ctx: RequestContext, projectId: string, collectionId: string) {
    return withTenant(ctx, async (tx) => {
      const current = await tx.collection.findFirst({ where: { id: collectionId, projectId } });
      if (!current) throw new NotFound("That collection");
      await tx.productCollection.deleteMany({ where: { collectionId } });
      await tx.collection.delete({ where: { id: collectionId } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "collection.deleted", targetType: "collection", targetId: collectionId });
      return { ok: true };
    });
  }
}
