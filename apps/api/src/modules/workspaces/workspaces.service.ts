import { Injectable } from "@nestjs/common";
import { systemDb, withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { DomainError, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

@Injectable()
export class WorkspacesService {
  listMine(userId: string) {
    return systemDb.workspaceMember.findMany({ where: { userId }, include: { workspace: { select: { id: true, name: true, kind: true } } } });
  }

  /** Everyone in the active workspace, owners first, then by join date. */
  async listMembers(ctx: RequestContext) {
    const rows = await withTenant(ctx, (tx) =>
      tx.workspaceMember.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
        include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      }),
    );
    return rows.map((m) => ({
      id: m.id,
      userId: m.userId,
      firstName: m.user.firstName,
      lastName: m.user.lastName,
      email: m.user.email,
      role: m.role,
      joinedAt: m.joinedAt,
    }));
  }

  /** Adds an existing user to the workspace. Only owners may invite (WS-01). */
  async addMember(ctx: RequestContext, email: string) {
    return withTenant(ctx, async (tx) => {
      const me = await tx.workspaceMember.findFirst({ where: { workspaceId: ctx.workspaceId, userId: ctx.userId } });
      if (me?.role !== "owner") throw new DomainError("forbidden", "Only the workspace owner can invite people.", 403);
      const user = await systemDb.user.findUnique({ where: { email: email.toLowerCase() } });
      if (!user) throw new NotFound("A Krepton account with that email");
      const m = await tx.workspaceMember.upsert({
        where: { workspaceId_userId: { workspaceId: ctx.workspaceId, userId: user.id } },
        update: {},
        create: { workspaceId: ctx.workspaceId, userId: user.id, role: "member", invitedBy: ctx.userId },
      });
      await audit(tx, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "member.added", targetType: "user", targetId: user.id });
      return m;
    });
  }
}
