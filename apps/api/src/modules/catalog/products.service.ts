import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Blocked, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { StorageService } from "../assets/storage.service";
import type { ProductInput } from "./product.schema";

// Prisma returns BigInt money; JSON can't carry it, so prices go out as strings.
const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

type Tx = Parameters<Parameters<typeof withTenant>[1]>[0];

const INCLUDE = {
  variants: { orderBy: { position: "asc" as const } },
  images: { orderBy: { position: "asc" as const } },
  collections: { include: { collection: true } },
};

@Injectable()
export class ProductsService {
  constructor(private readonly storage: StorageService) {}

  /** Adds signed image links, sold-this-month and collections for a whole list with a fixed number of queries. */
  private async shape(tx: Tx, projectId: string, products: any[]) {
    if (!products.length) return [];
    const ids = products.map((p) => p.id);
    const assetIds = [...new Set(products.flatMap((p) => p.images.map((i: any) => i.assetId as string)))];
    const assets = assetIds.length ? await tx.asset.findMany({ where: { id: { in: assetIds }, projectId } }) : [];
    const urls = new Map<string, string>();
    await Promise.all(assets.map(async (a) => urls.set(a.id, await this.storage.downloadUrl(a.storageKey))));

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sold = await tx.orderItem.groupBy({
      by: ["productId"],
      where: { productId: { in: ids }, order: { projectId, paymentState: "paid", createdAt: { gte: since } } },
      _sum: { quantity: true },
    });
    const soldBy = new Map(sold.map((s) => [s.productId, s._sum.quantity ?? 0]));

    return products.map((p) =>
      toJson({
        ...p,
        variants: p.variants.map((v: any) => ({ id: v.id, optionName: v.optionName, name: v.name, stock: v.stock, priceDeltaMinor: v.priceDeltaMinor })),
        images: p.images.map((i: any) => ({ id: i.id, assetId: i.assetId, position: i.position, url: urls.get(i.assetId) ?? null })),
        collections: p.collections.map((c: any) => ({ id: c.collection.id, name: c.collection.name })),
        soldThisMonth: soldBy.get(p.id) ?? 0,
      }),
    );
  }

  private async one(tx: Tx, projectId: string, id: string) {
    const p = await tx.product.findUnique({ where: { id }, include: INCLUDE });
    if (!p) throw new NotFound("That product");
    return (await this.shape(tx, projectId, [p]))[0];
  }

  private async checkCurrency(tx: Tx, projectId: string, currency?: string) {
    if (!currency) return;
    const s = await tx.storeSettings.findUnique({ where: { projectId } });
    if (s && s.currency.trim() !== currency) throw new Blocked(`This store sells in ${s.currency.trim()}. Use ${s.currency.trim()} for the price, or change the store currency first.`);
  }

  private async writeRelations(tx: Tx, ctx: RequestContext, projectId: string, productId: string, p: Partial<ProductInput>) {
    if (p.variants) {
      const existing = await tx.productVariant.findMany({ where: { productId }, select: { id: true } });
      const have = new Set(existing.map((e) => e.id));
      const keep = new Set(p.variants.map((v) => v.id).filter((id): id is string => !!id && have.has(id)));
      await tx.productVariant.deleteMany({ where: { productId, id: { notIn: [...keep] } } });
      for (const [position, v] of p.variants.entries()) {
        const data = { optionName: v.optionName, name: v.name, stock: v.stock ?? null, priceDeltaMinor: v.priceDeltaMinor ?? 0n, position };
        if (v.id && keep.has(v.id)) await tx.productVariant.update({ where: { id: v.id }, data });
        else await tx.productVariant.create({ data: { ...data, workspaceId: ctx.workspaceId, projectId, productId } });
      }
    }
    if (p.imageAssetIds) {
      const unique = [...new Set(p.imageAssetIds)];
      const found = unique.length ? await tx.asset.count({ where: { id: { in: unique }, projectId } }) : 0;
      if (found !== unique.length) throw new Blocked("One of the photos isn't available in this project. Upload it again.");
      await tx.productImage.deleteMany({ where: { productId } });
      if (unique.length) await tx.productImage.createMany({ data: unique.map((assetId, position) => ({ workspaceId: ctx.workspaceId, projectId, productId, assetId, position })) });
      await tx.product.update({ where: { id: productId }, data: { imageAssetId: unique[0] ?? null } });
    }
    if (p.collectionIds) {
      const unique = [...new Set(p.collectionIds)];
      const found = unique.length ? await tx.collection.count({ where: { id: { in: unique }, projectId } }) : 0;
      if (found !== unique.length) throw new Blocked("One of the collections wasn't found. Refresh and try again.");
      await tx.productCollection.deleteMany({ where: { productId } });
      if (unique.length) await tx.productCollection.createMany({ data: unique.map((collectionId) => ({ workspaceId: ctx.workspaceId, productId, collectionId })) });
    }
  }

  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const products = await tx.product.findMany({ where: { projectId, state: { not: "removed" } }, orderBy: { name: "asc" }, include: INCLUDE });
      return this.shape(tx, projectId, products);
    });
  }

  create(ctx: RequestContext, projectId: string, p: ProductInput) {
    const { variants, imageAssetIds, collectionIds, ...base } = p;
    return withTenant(ctx, async (tx) => {
      await this.checkCurrency(tx, projectId, base.currency);
      const created = await tx.product.create({ data: { ...base, workspaceId: ctx.workspaceId, projectId } });
      await this.writeRelations(tx, ctx, projectId, created.id, { variants, imageAssetIds, collectionIds });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "product.created", targetType: "product", targetId: created.id });
      return this.one(tx, projectId, created.id);
    });
  }

  update(ctx: RequestContext, productId: string, p: Partial<ProductInput>) {
    const { variants, imageAssetIds, collectionIds, ...base } = p;
    return withTenant(ctx, async (tx) => {
      const current = await tx.product.findUnique({ where: { id: productId } });
      if (!current) throw new NotFound("That product");
      const projectId = current.projectId;
      await this.checkCurrency(tx, projectId, base.currency);
      if (Object.keys(base).length) await tx.product.update({ where: { id: productId }, data: base });
      await this.writeRelations(tx, ctx, projectId, productId, { variants, imageAssetIds, collectionIds });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "product.updated", targetType: "product", targetId: productId });
      return this.one(tx, projectId, productId);
    });
  }

  /** Removing hides the product; past orders keep their own name and price snapshot (SHP-02). */
  remove(ctx: RequestContext, productId: string) {
    return withTenant(ctx, async (tx) => {
      const current = await tx.product.findUnique({ where: { id: productId } });
      if (!current) throw new NotFound("That product");
      const removed = await tx.product.update({ where: { id: productId }, data: { state: "removed" } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId: current.projectId, actorId: ctx.userId, action: "product.removed", targetType: "product", targetId: productId });
      return toJson(removed);
    });
  }
}
