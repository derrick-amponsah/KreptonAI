import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import type { RequestContext } from "../../common/request-context";
import type { ProductInput } from "./product.schema";

// Prisma returns BigInt money; JSON can't carry it, so prices go out as strings.
const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

@Injectable()
export class ProductsService {
  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => toJson(await tx.product.findMany({ where: { projectId, state: { not: "removed" } }, orderBy: { name: "asc" } })));
  }

  create(ctx: RequestContext, projectId: string, p: ProductInput) {
    return withTenant(ctx, async (tx) => toJson(await tx.product.create({ data: { ...p, workspaceId: ctx.workspaceId, projectId } })));
  }

  update(ctx: RequestContext, productId: string, p: Partial<ProductInput>) {
    return withTenant(ctx, async (tx) => toJson(await tx.product.update({ where: { id: productId }, data: p })));
  }

  /** Removing hides the product; past orders keep their own name and price snapshot (SHP-02). */
  remove(ctx: RequestContext, productId: string) {
    return withTenant(ctx, async (tx) => toJson(await tx.product.update({ where: { id: productId }, data: { state: "removed" } })));
  }
}
