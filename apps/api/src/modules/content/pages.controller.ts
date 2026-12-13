import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { PagesService } from "./pages.service";

const AddSchema = z.object({ title: z.string().min(1), slug: z.string().regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and dashes") });

@Controller("projects/:projectId/pages")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class PagesController {
  constructor(private readonly svc: PagesService) {}

  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.list(ctx, projectId);
  }

  @Post()
  @Requires("project.edit")
  add(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(AddSchema)) body: z.infer<typeof AddSchema>) {
    return this.svc.add(ctx, projectId, body);
  }

  @Patch(":pageId")
  @Requires("project.edit")
  rename(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("pageId") pageId: string, @Body() body: { title: string }) {
    return this.svc.rename(ctx, projectId, pageId, body.title);
  }

  @Delete(":pageId")
  @Requires("project.edit")
  remove(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("pageId") pageId: string) {
    return this.svc.remove(ctx, projectId, pageId);
  }
}
