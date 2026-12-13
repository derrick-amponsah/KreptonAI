import { Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ClaimsService } from "./claims.service";

@Controller("projects/:projectId/claims")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ClaimsController {
  constructor(private readonly svc: ClaimsService) {}

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.listOpen(ctx, projectId);
  }

  @Post(":claimId/confirm")
  @Requires("project.edit")
  confirm(@Ctx() ctx: RequestContext, @Param("claimId") claimId: string) {
    return this.svc.confirm(ctx, claimId);
  }
}
