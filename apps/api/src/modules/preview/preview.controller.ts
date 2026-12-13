import { Controller, Delete, Get, Header, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { PrepublishChecksService } from "./prepublish-checks.service";
import { PreviewLinksService } from "./preview-links.service";

@Controller()
export class PreviewController {
  constructor(private readonly checks: PrepublishChecksService, private readonly links: PreviewLinksService) {}

  @Get("projects/:projectId/checks")
  @UseGuards(SessionGuard, ProjectAccessGuard)
  @Requires("preview.view")
  run(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.checks.run(ctx, projectId);
  }

  @Post("projects/:projectId/preview-links")
  @UseGuards(SessionGuard, ProjectAccessGuard)
  @Requires("preview.share")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.links.create(ctx, projectId);
  }

  @Delete("projects/:projectId/preview-links/:linkId")
  @UseGuards(SessionGuard, ProjectAccessGuard)
  @Requires("preview.share")
  revoke(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("linkId") linkId: string) {
    return this.links.revoke(ctx, projectId, linkId);
  }

  @Get("review/:token")
  @Header("X-Robots-Tag", "noindex, nofollow")
  view(@Param("token") token: string) {
    return this.links.resolve(token);
  }
}
