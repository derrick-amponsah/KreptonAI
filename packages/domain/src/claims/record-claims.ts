import type { Tx } from "@krepton/db";
import { scanSection, type BriefFacts, type SectionContent } from "@krepton/shared";

/**
 * Scans AI-written content and stores anything the brief doesn't back up as an
 * unverified claim (GEN-05). Existing unverified AI claims for the section are replaced.
 */
export async function recordClaims(
  tx: Tx,
  a: { workspaceId: string; sectionId: string; content: SectionContent; facts: BriefFacts },
): Promise<number> {
  await tx.contentClaim.deleteMany({ where: { sectionId: a.sectionId, source: "ai", status: "unverified" } });
  const found = scanSection(a.content, a.facts);
  if (found.length) {
    await tx.contentClaim.createMany({
      data: found.map((c) => ({
        workspaceId: a.workspaceId,
        sectionId: a.sectionId,
        claimType: c.type,
        detectedText: c.text,
        path: c.path,
        source: "ai" as const,
      })),
    });
  }
  return found.length;
}

/** Number of unverified claims on public pages; publishing is blocked while > 0 (PRE-05). */
export async function countBlockingClaims(tx: Tx, projectId: string): Promise<number> {
  return tx.contentClaim.count({ where: { status: "unverified", section: { page: { projectId } } } });
}
