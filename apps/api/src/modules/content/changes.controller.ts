import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";

/** Draft edits not yet live (contract editor.changes). */
@Controller("projects/:projectId/changes")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ChangesController {
  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return withTenant(ctx, (tx) =>
      tx.draftChange.findMany({
        where: { projectId, releaseId: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, area: true, summary: true, beforeText: true, afterText: true, createdAt: true },
      }),
    );
  }
}
