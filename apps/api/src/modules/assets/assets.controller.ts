import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { AssetsService } from "./assets.service";

@Controller("projects/:projectId/assets")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class AssetsController {
  constructor(private readonly svc: AssetsService) {}

  @Post()
  @Requires("project.edit")
  create(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { fileName: string; mimeType: string; bytes: number; altText?: string; isDecorative?: boolean }) {
    return this.svc.createUpload(ctx, projectId, body);
  }

  @Get(":assetId/link")
  @Requires("project.view")
  link(@Ctx() ctx: RequestContext, @Param("assetId") assetId: string) {
    return this.svc.link(ctx, assetId);
  }
}
