import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { NotFound, type ProjectRole } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

@Injectable()
export class RolesService {
  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) =>
      tx.projectRoleGrant.findMany({ where: { projectId, revokedAt: null }, include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } }),
    );
  }

  /** Assigns editing, publishing or read-only access to one project (KRE-COL-01). */
  assign(ctx: RequestContext, projectId: string, input: { userId: string; role: ProjectRole; financeAccess?: boolean }) {
    return withTenant(ctx, async (tx) => {
      const member = await tx.workspaceMember.findFirst({ where: { workspaceId: ctx.workspaceId, userId: input.userId } });
      if (!member) throw new NotFound("That person");
      // Granting the same role twice just updates finance access instead of stacking duplicate grants.
      const existing = await tx.projectRoleGrant.findFirst({ where: { projectId, userId: input.userId, role: input.role, revokedAt: null } });
      if (existing) return tx.projectRoleGrant.update({ where: { id: existing.id }, data: { financeAccess: !!input.financeAccess } });
      const grant = await tx.projectRoleGrant.create({
        data: { workspaceId: ctx.workspaceId, projectId, userId: input.userId, role: input.role, financeAccess: !!input.financeAccess, grantedBy: ctx.userId },
      });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "role.assigned", targetType: "user", targetId: input.userId, detail: { role: input.role } });
      return grant;
    });
  }

  /** Revoking access takes effect on the next request and never touches the live site. */
  revoke(ctx: RequestContext, projectId: string, grantId: string) {
    return withTenant(ctx, async (tx) => {
      const g = await tx.projectRoleGrant.findFirst({ where: { id: grantId, projectId, revokedAt: null } });
      if (!g) throw new NotFound("That access");
      await tx.projectRoleGrant.update({ where: { id: grantId }, data: { revokedAt: new Date() } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "role.revoked", targetType: "user", targetId: g.userId });
      return { ok: true };
    });
  }
}
