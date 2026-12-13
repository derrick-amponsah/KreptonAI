import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { ProductSchema, type ProductInput } from "./product.schema";
import { ProductsService } from "./products.service";

@Controller("projects/:projectId/products")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ProductsController {
  constructor(private readonly svc: ProductsService) {}

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post()
  @Requires("catalog.manage")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(ProductSchema)) body: ProductInput) {
    return this.svc.create(ctx, projectId, body);
  }

  @Patch(":productId")
  @Requires("catalog.manage")
  update(@Ctx() ctx: RequestContext, @Param("productId") productId: string, @Body(new ZodPipe(ProductSchema.partial())) body: Partial<ProductInput>) {
    return this.svc.update(ctx, productId, body);
  }

  @Delete(":productId")
  @Requires("catalog.manage")
  remove(@Ctx() ctx: RequestContext, @Param("productId") productId: string) {
    return this.svc.remove(ctx, productId);
  }
}
