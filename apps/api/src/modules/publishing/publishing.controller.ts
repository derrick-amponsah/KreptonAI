import { Body, Controller, Get, Param, Post, Put, UseGuards } from "@nestjs/common";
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
