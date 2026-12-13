import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import type { RequestContext } from "../../common/request-context";
import type { BriefInput } from "./brief.schema";
import { missingFacts } from "./missing-facts";

@Injectable()
export class BriefsService {
  get(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const brief = await tx.brief.findUnique({ where: { projectId } });
      return { brief, missing: brief ? missingFacts({ mainAction: brief.mainAction, contact: brief.contactJson as BriefInput["contact"] }) : [] };
    });
  }

  /** Saves the brief (autosave-friendly upsert) and returns what's still missing (KRE-BRF-01). */
  save(ctx: RequestContext, projectId: string, b: BriefInput) {
    return withTenant(ctx, async (tx) => {
      const data = {
        businessName: b.businessName, audience: b.audience, purpose: b.purpose, mainAction: b.mainAction,
        contactJson: b.contact, factsJson: b.facts, tone: b.tone, logoAssetId: b.logoAssetId,
      };
      const brief = await tx.brief.upsert({ where: { projectId }, update: data, create: { ...data, workspaceId: ctx.workspaceId, projectId } });
      return { brief, missing: missingFacts(b) };
    });
  }
}
