import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { DomainsService } from "./domains.service";

@Controller("projects/:projectId/domains")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class DomainsController {
  constructor(private readonly svc: DomainsService) {}

  @Post()
  @Requires("domain.manage")
  connect(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { hostname: string }) {
    return this.svc.connect(ctx, projectId, body.hostname);
  }

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post(":domainId/recheck")
  @Requires("domain.manage")
  recheck(@Ctx() ctx: RequestContext, @Param("domainId") domainId: string) {
    return this.svc.recheck(ctx, domainId);
  }
}
