import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { withTenant } from "@krepton/db";
import { can, DomainError, NotFound, type Action } from "@krepton/shared";
import { REQUIRES_KEY } from "./requires.decorator";
import type { AppRequest } from "./request-context";

/**
 * Checks the user's role on :projectId (layer 3 of design review 9.2).
 * No visible grant -> "Not found" (never confirms the project exists).
 * Visible but not allowed -> 403 with a clear message.
 */
@Injectable()
export class ProjectAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const action = this.reflector.get<Action>(REQUIRES_KEY, ec.getHandler());
    if (!action) return true;
    const req = ec.switchToHttp().getRequest<AppRequest>();
    const projectId = String(req.params.projectId ?? "");
    if (!req.ctx || !projectId) throw new NotFound("That project");

    const { grants, isOwner } = await withTenant(req.ctx, async (tx) => {
      const member = await tx.workspaceMember.findFirst({ where: { workspaceId: req.ctx!.workspaceId, userId: req.ctx!.userId } });
      const project = await tx.project.findUnique({ where: { id: projectId } }); // RLS hides other projects
      if (!project) return { grants: [], isOwner: false };
      const rows = await tx.projectRoleGrant.findMany({ where: { projectId, userId: req.ctx!.userId, revokedAt: null } });
      return { grants: rows.map((r) => ({ role: r.role, financeAccess: r.financeAccess })), isOwner: member?.role === "owner" };
    });

    const effective = isOwner ? [...grants, { role: "owner" as const, financeAccess: true }] : grants;
    if (effective.length === 0) throw new NotFound("That project");
    if (!can(effective, action)) throw new DomainError("forbidden", "You don't have permission to do that on this project. Ask the workspace owner.", 403);
    req.ctx.grants = effective;
    return true;
  }
}
