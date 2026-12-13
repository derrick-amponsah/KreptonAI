import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";

/** Who published which version and when (COL-02). */
@Controller("projects/:projectId/history")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ReleaseHistoryController {
  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return withTenant(ctx, (tx) => tx.auditLog.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 100 }));
  }
}
