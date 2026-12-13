import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import type { TaxRule } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

// Prisma returns BigInt money; JSON can't carry it, so amounts go out as strings.
const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

@Injectable()
export class StoreSettingsService {
  get(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => toJson(await tx.storeSettings.findUnique({ where: { projectId } })));
  }

  /**
   * Currency, delivery charge and merchant-supplied tax treatment (SHP-06).
   * Creates the settings row on first save so a new store can be set up from the Products screen.
   */
  update(ctx: RequestContext, projectId: string, s: { currency?: string; deliveryChargeMinor?: bigint; taxRules?: TaxRule[]; provider?: string; providerAccountRef?: string }) {
    const data = {
      currency: s.currency,
      deliveryChargeMinor: s.deliveryChargeMinor,
      taxRulesJson: s.taxRules as object | undefined,
      provider: s.provider,
      providerAccountRef: s.providerAccountRef,
      checkoutEnabled: s.providerAccountRef ? true : undefined,
    };
    return withTenant(ctx, async (tx) =>
      toJson(
        await tx.storeSettings.upsert({
          where: { projectId },
          update: data,
          create: { ...data, workspaceId: ctx.workspaceId, projectId, currency: s.currency ?? "GHS" },
        }),
      ),
    );
  }

  /** Checkout pause switch: the store shows a notice and the WhatsApp contact (design review 9.4). */
  setPaused(ctx: RequestContext, projectId: string, paused: boolean) {
    return withTenant(ctx, async (tx) => {
      const s = await tx.storeSettings.update({ where: { projectId }, data: { checkoutPaused: paused } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: paused ? "checkout.paused" : "checkout.resumed", targetType: "store", targetId: s.id });
      return toJson(s);
    });
  }
}
