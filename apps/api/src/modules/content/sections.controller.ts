import { Body, Controller, Param, Put, UseGuards } from "@nestjs/common";
import type { SectionContent } from "@krepton/shared";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { SectionsService } from "./sections.service";

@Controller("projects/:projectId/sections")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class SectionsController {
  constructor(private readonly svc: SectionsService) {}

  @Put(":sectionId")
  @Requires("project.edit")
  update(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string, @Body() body: SectionContent) {
    return this.svc.update(ctx, projectId, sectionId, body);
  }
}
