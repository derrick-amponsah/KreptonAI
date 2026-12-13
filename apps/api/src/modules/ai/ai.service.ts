import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { recordClaims } from "@krepton/domain";
import { Blocked, Conflict, NotFound, type SectionContent } from "@krepton/shared";
import { QueueService } from "../../common/queue.service";
import type { RequestContext } from "../../common/request-context";
import { briefFacts } from "./brief-facts";

@Injectable()
export class AiService {
  constructor(private readonly queues: QueueService) {}

  /** Queues the first draft (KRE-GEN-01). The worker writes pages and records claims. */
  async generateDraft(ctx: RequestContext, projectId: string) {
    const brief = await withTenant(ctx, (tx) => tx.brief.findUnique({ where: { projectId } }));
    if (!brief) throw new Blocked("Finish the business brief first.");
    const job = await this.queues.add("ai", "draft", { ...ctx, projectId }, `draft:${projectId}:${Date.now()}`);
    return { jobId: job.id, status: "queued" };
  }

  /** Queues a rework of one section; the result is a suggestion, never applied automatically (KRE-GEN-02). */
  async requestRework(ctx: RequestContext, projectId: string, sectionId: string, instruction: string) {
    const s = await withTenant(ctx, async (tx) => {
      const section = await tx.pageSection.findFirst({ where: { id: sectionId, page: { projectId } } });
      if (!section) throw new NotFound("That section");
      return tx.aiSuggestion.create({ data: { workspaceId: ctx.workspaceId, sectionId, requestedBy: ctx.userId, instruction } });
    });
    await this.queues.add("ai", "rework", { ...ctx, projectId, suggestionId: s.id }, `rework:${s.id}`);
    return s;
  }

  /** Applying replaces only that section and re-scans it for unverified claims. */
  apply(ctx: RequestContext, projectId: string, suggestionId: string) {
    return withTenant(ctx, async (tx) => {
      const s = await tx.aiSuggestion.findUnique({ where: { id: suggestionId } });
      if (!s || s.state !== "pending" || !s.proposedJson) throw new Conflict("This suggestion is no longer available.");
      const section = await tx.pageSection.update({ where: { id: s.sectionId }, data: { contentJson: s.proposedJson as object } });
      await tx.aiSuggestion.update({ where: { id: s.id }, data: { state: "applied" } });
      const brief = await tx.brief.findUniqueOrThrow({ where: { projectId } });
      await recordClaims(tx, { workspaceId: ctx.workspaceId, sectionId: section.id, content: s.proposedJson as SectionContent, facts: briefFacts(brief) });
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      return section;
    });
  }

  listPending(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) =>
      tx.aiSuggestion.findMany({ where: { state: "pending", section: { page: { projectId } } }, orderBy: { createdAt: "desc" } }),
    );
  }

  async getSuggestion(ctx: RequestContext, projectId: string, suggestionId: string) {
    const s = await withTenant(ctx, (tx) => tx.aiSuggestion.findFirst({ where: { id: suggestionId, section: { page: { projectId } } } }));
    if (!s) throw new NotFound("That suggestion");
    return s;
  }

  dismiss(ctx: RequestContext, suggestionId: string) {
    return withTenant(ctx, (tx) => tx.aiSuggestion.update({ where: { id: suggestionId }, data: { state: "dismissed" } }));
  }
}
