import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { OrdersService } from "./orders.service";

@Controller("projects/:projectId/orders")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class OrdersController {
  constructor(private readonly svc: OrdersService) {}

  @Get()
  @Requires("order.read")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Query("search") search?: string, @Query("tab") tab?: "pending" | "to_fulfil" | "fulfilled") {
    return this.svc.list(ctx, projectId, { search, tab });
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
