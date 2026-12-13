import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { Ctx } from "../../common/ctx.decorator";
import { ProjectAccessGuard } from "../../common/project-access.guard";
import type { RequestContext } from "../../common/request-context";
import { Requires } from "../../common/requires.decorator";
import { SessionGuard } from "../../common/session.guard";

/** Who published which version and when (COL-02). Release entries also carry the release `summary`. */
@Controller("projects/:projectId/history")
@UseGuards(SessionGuard, ProjectAccessGuard)
export class ReleaseHistoryController {
  @Get()
  @Requires("project.view")
  list(@Ctx() ctx: RequestContext, @Param("projectId") projectId: string) {
    return withTenant(ctx, async (tx) => {
      const rows = await tx.auditLog.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 100 });
      const ids = [...new Set(rows.filter((r) => r.targetType === "release" && r.targetId).map((r) => r.targetId!))];
      const releases = ids.length ? await tx.release.findMany({ where: { id: { in: ids } }, select: { id: true, summary: true } }) : [];
      const summaries = new Map(releases.map((r) => [r.id, r.summary]));
      return rows.map((r) => {
        const base = { ...r, id: String(r.id) }; // BigInt ids leave as strings
        return r.targetType === "release" && r.targetId && summaries.get(r.targetId) ? { ...base, summary: summaries.get(r.targetId) } : base;
      });
    });
  }
}
