import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { DiscountsService } from "./discounts.service";
import { CreateDiscountSchema, UpdateDiscountSchema, type CreateDiscountInput, type UpdateDiscountInput } from "./discounts.schema";

// Uses "catalog.manage" (owners and merchant operators): a dedicated action lives in roles.ts, which this pass does not own.
@Controller("projects/:projectId/discounts")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class DiscountsController {
  constructor(private readonly svc: DiscountsService) {}

  @Get()
  @Requires("catalog.manage")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post()
  @Requires("catalog.manage")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(CreateDiscountSchema)) body: CreateDiscountInput) {
    return this.svc.create(ctx, projectId, body);
  }

  @Patch(":discountId")
  @Requires("catalog.manage")
  update(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("discountId") id: string, @Body(new ZodPipe(UpdateDiscountSchema)) body: UpdateDiscountInput) {
    return this.svc.update(ctx, projectId, id, body);
  }

  @Delete(":discountId")
  @Requires("catalog.manage")
  remove(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("discountId") id: string) {
    return this.svc.remove(ctx, projectId, id);
  }
}
