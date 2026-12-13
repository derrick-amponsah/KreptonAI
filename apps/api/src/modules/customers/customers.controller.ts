import { Body, Controller, Get, Param, Patch, Query, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { CustomersService } from "./customers.service";
import { UpdateCustomerSchema, type UpdateCustomerInput } from "./customers.schema";

@Controller("projects/:projectId/customers")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class CustomersController {
  constructor(private readonly svc: CustomersService) {}

  @Get()
  @Requires("order.read")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Query("query") query?: string) {
    return this.svc.list(ctx, projectId, query);
  }

  @Get(":customerId")
  @Requires("order.read")
  get(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("customerId") customerId: string) {
    return this.svc.get(ctx, projectId, customerId);
  }

  @Patch(":customerId")
  @Requires("order.fulfil")
  update(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("customerId") customerId: string, @Body(new ZodPipe(UpdateCustomerSchema)) body: UpdateCustomerInput) {
    return this.svc.update(ctx, projectId, customerId, body);
  }
}
