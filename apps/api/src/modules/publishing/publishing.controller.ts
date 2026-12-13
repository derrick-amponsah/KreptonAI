import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { PublishingService } from "./publishing.service";

@Controller("projects/:projectId/publishing")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class PublishingController {
  constructor(private readonly svc: PublishingService) {}

  @Put("address")
  @Requires("site.publish")
  address(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { subdomain: string }) {
    return this.svc.claimAddress(ctx, projectId, body.subdomain.toLowerCase());
  }

  @Get("address-available")
  @Requires("project.view")
  addressAvailable(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Query("subdomain") subdomain: string) {
    return this.svc.addressAvailable(ctx, projectId, subdomain);
  }

  @Post("restore")
  @Requires("site.publish")
  restore(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { releaseId: string }) {
    return this.svc.restore(ctx, projectId, body.releaseId);
  }

  @Post()
  @Requires("site.publish")
  publish(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.publish(ctx, projectId);
  }

  @Get()
  @Requires("project.view")
  status(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.status(ctx, projectId);
  }

  @Post("retry")
  @Requires("site.publish")
  retry(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.retry(ctx, projectId);
  }

  @Post("cancel")
  @Requires("site.publish")
  cancel(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.cancel(ctx, projectId);
  }
}
