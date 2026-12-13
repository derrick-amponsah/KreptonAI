import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import type { TaxRule } from "@krepton/shared";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { StoreSettingsService } from "./store-settings.service";

@Controller("projects/:projectId/store")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class StoreSettingsController {
  constructor(private readonly svc: StoreSettingsService) {}

  @Get()
  @Requires("project.view")
  get(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.get(ctx, projectId);
  }

  @Patch()
  @Requires("catalog.manage")
  update(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { currency?: string; deliveryChargeMinor?: string; taxRules?: TaxRule[]; provider?: string; providerAccountRef?: string }) {
    return this.svc.update(ctx, projectId, { ...body, deliveryChargeMinor: body.deliveryChargeMinor != null && body.deliveryChargeMinor !== "" ? BigInt(body.deliveryChargeMinor) : undefined });
  }

  @Post("pause")
  @Requires("catalog.manage")
  pause(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { paused: boolean }) {
    return this.svc.setPaused(ctx, projectId, body.paused);
  }
}
