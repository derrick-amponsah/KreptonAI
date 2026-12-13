import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";
import { AiService } from "./ai.service";

@Controller("projects/:projectId/ai")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class AiController {
  constructor(private readonly svc: AiService) {}

  @Post("draft")
  @Requires("ai.generate")
  draft(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.generateDraft(ctx, projectId);
  }

  @Post("sections/:sectionId/rework")
  @Requires("ai.generate")
  rework(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("sectionId") sectionId: string, @Body() body: { instruction: string }) {
    return this.svc.requestRework(ctx, projectId, sectionId, body.instruction || "Make it clearer and shorter");
  }

  /** Pending suggestions for the project, so the editor can show results after a reload (KRE-GEN-02). */
  @Get("suggestions")
  @Requires("project.view")
  suggestions(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return this.svc.listPending(ctx, projectId);
  }

  /** One suggestion; proposedJson stays null until the worker has written it. */
  @Get("suggestions/:id")
  @Requires("project.view")
  suggestion(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("id") id: string) {
    return this.svc.getSuggestion(ctx, projectId, id);
  }

  @Post("suggestions/:id/apply")
  @Requires("project.edit")
  apply(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string, @Param("id") id: string) {
    return this.svc.apply(ctx, projectId, id);
  }

  @Post("suggestions/:id/dismiss")
  @Requires("project.edit")
  dismiss(@Ctx() ctx: RequestContext, @Param("id") id: string) {
    return this.svc.dismiss(ctx, id);
  }
}
