import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Conflict, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import type { CreateDiscountInput, UpdateDiscountInput } from "./discounts.schema";

const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

@Injectable()
export class DiscountsService {
  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => toJson(await tx.discount.findMany({ where: { projectId }, orderBy: { createdAt: "desc" } })));
  }

  create(ctx: RequestContext, projectId: string, input: CreateDiscountInput) {
    return withTenant(ctx, async (tx) => {
      const dup = await tx.discount.findFirst({ where: { projectId, code: input.code } });
      if (dup) throw new Conflict("You already have a code with that name.");
      const d = await tx.discount.create({
        data: {
          workspaceId: ctx.workspaceId, projectId, code: input.code, kind: input.kind,
          percentBp: input.kind === "percent" ? input.percentBp : null,
          amountMinor: input.kind === "fixed" ? input.amountMinor : null,
          usageLimit: input.usageLimit ?? null, endsAt: input.endsAt ? new Date(input.endsAt) : null,
        },
      });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "discount.create", targetType: "discount", targetId: d.id });
      return toJson(d);
    });
  }

  update(ctx: RequestContext, projectId: string, discountId: string, input: UpdateDiscountInput) {
    return withTenant(ctx, async (tx) => {
      const d = await tx.discount.findFirst({ where: { id: discountId, projectId } });
      if (!d) throw new NotFound("That discount");
      const data: Record<string, unknown> = {};
      if (input.active !== undefined) data.active = input.active;
      if (input.usageLimit !== undefined) data.usageLimit = input.usageLimit;
      if (input.endsAt !== undefined) data.endsAt = input.endsAt ? new Date(input.endsAt) : null;
      const u = await tx.discount.update({ where: { id: discountId }, data });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "discount.update", targetType: "discount", targetId: discountId });
      return toJson(u);
    });
  }

  remove(ctx: RequestContext, projectId: string, discountId: string) {
    return withTenant(ctx, async (tx) => {
      const d = await tx.discount.findFirst({ where: { id: discountId, projectId } });
      if (!d) throw new NotFound("That discount");
      await tx.discount.delete({ where: { id: discountId } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "discount.delete", targetType: "discount", targetId: discountId });
      return { ok: true };
    });
  }
}
