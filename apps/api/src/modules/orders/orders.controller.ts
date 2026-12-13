import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { BulkFulfilSchema, ManualOrderSchema, type BulkFulfilInput, type ManualOrderInput } from "./orders.schema";
import { OrdersService } from "./orders.service";

@Controller("projects/:projectId/orders")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class OrdersController {
  constructor(private readonly svc: OrdersService) {}

  @Get()
  @Requires("order.read")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Query("search") search?: string, @Query("tab") tab?: "pending" | "to_fulfil" | "fulfilled" | "cancelled", @Query("since") since?: string, @Query("take") take?: string) {
    return this.svc.list(ctx, projectId, { search, tab, since, take: take ? Number(take) : undefined });
  }

  @Post()
  @Requires("order.fulfil")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(ManualOrderSchema)) body: ManualOrderInput) {
    return this.svc.create(ctx, projectId, body);
  }

  @Post("bulk-fulfil")
  @Requires("order.fulfil")
  bulk(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(BulkFulfilSchema)) body: BulkFulfilInput) {
    return this.svc.bulkFulfil(ctx, projectId, body);
  }

  @Get(":orderId")
  @Requires("order.read")
  get(@Ctx() ctx: RequestContext, @Param("orderId") orderId: string) {
    return this.svc.get(ctx, orderId);
  }

  @Post(":orderId/fulfilment")
  @Requires("order.fulfil")
  fulfil(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("orderId") orderId: string, @Body() body: { state: "in_progress" | "fulfilled" }) {
    return this.svc.setFulfilment(ctx, projectId, orderId, body.state);
  }
}
