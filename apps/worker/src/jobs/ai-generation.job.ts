import type { Job } from "bullmq";
import { withTenant } from "@krepton/db";
import { recordClaims } from "@krepton/domain";
import { completeJson } from "../ai/llm-client";
import { draftPrompt, reworkPrompt } from "../ai/prompt-builder";
import { DraftSchema, SectionContentSchema } from "../ai/draft-schema";
import { briefFacts } from "../ai/brief-facts";

type Data = { userId: string; workspaceId: string; projectId: string; suggestionId?: string };

/** Drafts a whole site or reworks one section, then records unverified claims (GEN-01, GEN-05). */
export async function aiGenerationJob(job: Job<Data>) {
  const ctx = { userId: job.data.userId, workspaceId: job.data.workspaceId };
  const brief = await withTenant(ctx, (tx) => tx.brief.findUniqueOrThrow({ where: { projectId: job.data.projectId }, include: { project: true } }));
  const facts = briefFacts(brief);

  if (job.name === "rework") {
    const s = await withTenant(ctx, (tx) => tx.aiSuggestion.findUniqueOrThrow({ where: { id: job.data.suggestionId! }, include: { section: true } }));
    const p = reworkPrompt(s.section.contentJson, s.instruction, facts);
    const content = SectionContentSchema.parse(await completeJson(p.system, p.user));
    await withTenant(ctx, (tx) => tx.aiSuggestion.update({ where: { id: s.id }, data: { proposedJson: content } }));
    return { suggestionId: s.id };
  }

  const p = draftPrompt({ ...brief, type: brief.project.type }, facts);
  const draft = DraftSchema.parse(await completeJson(p.system, p.user));
  await withTenant(ctx, async (tx) => {
    await tx.page.deleteMany({ where: { projectId: job.data.projectId } }); // a new first draft replaces the old draft only
    for (const [i, page] of draft.pages.entries()) {
      const created = await tx.page.create({ data: { workspaceId: ctx.workspaceId, projectId: job.data.projectId, slug: page.slug, title: page.title, navLabel: page.title, navOrder: i } });
      for (const [pos, section] of page.sections.entries()) {
        const s = await tx.pageSection.create({ data: { workspaceId: ctx.workspaceId, pageId: created.id, kind: section.kind, position: pos, contentJson: section.content } });
        await recordClaims(tx, { workspaceId: ctx.workspaceId, sectionId: s.id, content: section.content, facts });
      }
    }
    await tx.project.update({ where: { id: job.data.projectId }, data: { hasUnpublished: true } });
  });
  return { pages: draft.pages.length };
}
