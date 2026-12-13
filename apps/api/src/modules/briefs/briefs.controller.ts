import { Body, Controller, Get, Param, Put, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { BriefSchema, type BriefInput } from "./brief.schema";
import { BriefsService } from "./briefs.service";

@Controller("projects/:projectId/brief")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class BriefsController {
  constructor(private readonly svc: BriefsService) {}

  @Get()
  @Requires("project.view")
  get(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.get(ctx, projectId);
  }

  @Put()
  @Requires("brief.edit")
  save(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(BriefSchema)) body: BriefInput) {
    return this.svc.save(ctx, projectId, body);
  }
}
