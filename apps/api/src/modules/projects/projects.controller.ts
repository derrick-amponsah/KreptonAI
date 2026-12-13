import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { ProjectsService } from "./projects.service";

const CreateSchema = z.object({ name: z.string().min(1, "Enter a project name"), type: z.enum(["landing", "website", "store"]) });

@Controller("projects")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ProjectsController {
  constructor(private readonly svc: ProjectsService) {}

  @Post()
  create(@Ctx() ctx: RequestContext, @Body(new ZodPipe(CreateSchema)) body: z.infer<typeof CreateSchema>) {
    return this.svc.create(ctx, body);
  }

  @Get()
  list(@Ctx() ctx: RequestContext) {
    return this.svc.list(ctx);
  }

  @Get(":projectId")
  @Requires("project.view")
  get(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.get(ctx, projectId);
  }

  @Post(":projectId/offline")
  @Requires("site.take_offline")
  offline(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body() body: { confirmSubdomain: string }) {
    return this.svc.takeOffline(ctx, projectId, body.confirmSubdomain);
  }
}
