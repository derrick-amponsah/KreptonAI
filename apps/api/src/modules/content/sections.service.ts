import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import type { SectionContent } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

@Injectable()
export class SectionsService {
  /**
   * Saves an owner's edit (KRE-EDT-01). Text the owner types is their own claim (PRD section 8),
   * so AI claims on the fields they changed are marked "replaced".
   */
  update(ctx: RequestContext, projectId: string, sectionId: string, content: SectionContent) {
    return withTenant(ctx, async (tx) => {
      const before = await tx.pageSection.findUniqueOrThrow({ where: { id: sectionId } });
      const changed = changedPaths(before.contentJson as SectionContent, content);
      const section = await tx.pageSection.update({ where: { id: sectionId }, data: { contentJson: content as object } });
      if (changed.length) {
        await tx.contentClaim.updateMany({
          where: { sectionId, status: "unverified", OR: changed.map((p) => ({ path: { startsWith: p } })) },
          data: { status: "replaced", confirmedBy: ctx.userId, confirmedAt: new Date() },
        });
      }
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      return section;
    });
  }
}

function changedPaths(a: unknown, b: unknown, path = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => changedPaths((a as any)[k], (b as any)[k], path ? `${path}.${k}` : k));
}
