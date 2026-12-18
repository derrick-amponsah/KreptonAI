import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { PagesService } from "./pages.service";
import { SectionsService } from "./sections.service";

const AddSectionSchema = z.object({ kind: z.string().min(1), position: z.number().int().min(0).optional() });
const TemplateSchema = z.object({ templateId: z.string().min(1), replace: z.boolean().optional() });
const ReorderSchema = z.object({ pageIds: z.array(z.string().uuid()) });
const AddSchema = z.object({ title: z.string().min(1), slug: z.string().regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and dashes") });

@Controller("projects/:projectId/pages")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class PagesController {
  constructor(private readonly svc: PagesService, private readonly sections: SectionsService) {}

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

  @Post("template")
  @Requires("project.edit")
  applyTemplate(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(TemplateSchema)) body: z.infer<typeof TemplateSchema>) {
    return this.svc.applyTemplate(ctx, projectId, body.templateId, body.replace ?? false);
  }

  @Post("reorder")
  @Requires("project.edit")
  reorder(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Body(new ZodPipe(ReorderSchema)) body: z.infer<typeof ReorderSchema>) {
    return this.svc.reorder(ctx, projectId, body.pageIds);
  }

  @Post(":pageId/sections")
  @Requires("project.edit")
  addSection(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("pageId") pageId: string, @Body(new ZodPipe(AddSectionSchema)) body: z.infer<typeof AddSectionSchema>) {
    return this.sections.add(ctx, projectId, pageId, body);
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
