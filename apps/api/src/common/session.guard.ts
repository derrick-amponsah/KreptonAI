import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { systemDb } from "@krepton/db";
import { DomainError } from "@krepton/shared";
import { resolveSession, SESSION_COOKIE } from "./sessions";
import type { AppRequest } from "./request-context";

/**
 * Requires a live session (table "sessions") and an x-workspace-id header for a workspace
 * the user belongs to. Sets req.ctx used by withTenant() for row-level security.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const req = ec.switchToHttp().getRequest<AppRequest>();
    const session = await resolveSession(req.cookies?.[SESSION_COOKIE]);
    if (!session) throw new DomainError("signed_out", "Your session ended. Sign in again.", 401);

    const workspaceId = String(req.headers["x-workspace-id"] ?? "");
    const membership = workspaceId
      ? await systemDb.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId: session.userId } } })
      : null;
    if (!membership) throw new DomainError("not_found", "That workspace wasn't found.", 404);

    req.ctx = { userId: session.userId, workspaceId };
    return true;
  }
}
