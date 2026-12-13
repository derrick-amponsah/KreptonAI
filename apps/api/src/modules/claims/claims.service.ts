import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

@Injectable()
export class ClaimsService {
  listOpen(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) => tx.contentClaim.findMany({ where: { status: "unverified", section: { page: { projectId } } }, include: { section: { select: { id: true, kind: true, page: { select: { title: true } } } } } }));
  }

  /** The owner confirms an AI claim is true; who and when are recorded (EDT-06). */
  confirm(ctx: RequestContext, claimId: string) {
    return withTenant(ctx, async (tx) => {
      const c = await tx.contentClaim.findUnique({ where: { id: claimId } });
      if (!c) throw new NotFound("That flag");
      return tx.contentClaim.update({ where: { id: claimId }, data: { status: "confirmed", confirmedBy: ctx.userId, confirmedAt: new Date() } });
    });
  }
}
