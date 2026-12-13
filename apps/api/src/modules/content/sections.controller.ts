import { Body, Controller, Delete, Param, Post, Put, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { ZodPipe } from "../../common/zod.pipe";
import type { SectionContent } from "@krepton/shared";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { SectionsService } from "./sections.service";

const MoveSchema = z.object({ direction: z.enum(["up", "down"]) });

@Controller("projects/:projectId/sections")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class SectionsController {
  constructor(private readonly svc: SectionsService) {}

  @Put(":sectionId")
  @Requires("project.edit")
  update(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string, @Body() body: SectionContent) {
    return this.svc.update(ctx, projectId, sectionId, body);
  }

  @Delete(":sectionId")
  @Requires("project.edit")
  remove(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string) {
    return this.svc.remove(ctx, projectId, sectionId);
  }

  @Post(":sectionId/duplicate")
  @Requires("project.edit")
  duplicate(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string) {
    return this.svc.duplicate(ctx, projectId, sectionId);
  }

  @Post(":sectionId/move")
  @Requires("project.edit")
  move(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string, @Body(new ZodPipe(MoveSchema)) body: z.infer<typeof MoveSchema>) {
    return this.svc.move(ctx, projectId, sectionId, body.direction);
  }
}
