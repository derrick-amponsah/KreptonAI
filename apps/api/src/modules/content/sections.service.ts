import { Injectable } from "@nestjs/common";
import { withTenant, type Tx } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Blocked, NotFound } from "@krepton/shared";
import type { SectionContent } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { KIND_LABEL, SECTION_KINDS, defaultContent, recordChange } from "./draft-changes";

type Json = Record<string, any>;

@Injectable()
export class SectionsService {
  /**
   * Saves an owner's edit (KRE-EDT-01). Text the owner types is their own claim (PRD section 8),
   * so AI claims on the fields they changed are marked "replaced".
   */
  update(ctx: RequestContext, projectId: string, sectionId: string, content: SectionContent) {
    return withTenant(ctx, async (tx) => {
      const before = await this.find(tx, projectId, sectionId);
      const changed = changedPaths(before.contentJson as SectionContent, content);
      const section = await tx.pageSection.update({ where: { id: sectionId }, data: { contentJson: content as object } });
      if (changed.length) {
        await tx.contentClaim.updateMany({
          where: { sectionId, status: "unverified", OR: changed.map((p) => ({ path: { startsWith: p } })) },
          data: { status: "replaced", confirmedBy: ctx.userId, confirmedAt: new Date() },
        });
      }
      await tx.project.update({ where: { id: projectId }, data: { hasUnpublished: true } });
      const area = areaOf(before.page.title, before.kind);
      const b = (before.contentJson ?? {}) as Json;
      const a = (content ?? {}) as Json;
      for (const [field, label] of [["heading", "Headline"], ["body", "Text"]] as const) {
        if (str(b[field]) !== str(a[field])) {
          await recordChange(tx, ctx, projectId, { area, summary: `${label} changed`, beforeText: str(b[field]) || null, afterText: str(a[field]) || null });
        }
      }
      const others = changed.map((p) => p.split(".")[0]).filter((p) => p !== "heading" && p !== "body");
      if (others.length) {
        await recordChange(tx, ctx, projectId, { area, summary: summariseOthers([...new Set(others)]) });
      }
      return section;
    });
  }

  /** Adds a section with default content and renumbers positions. */
  add(ctx: RequestContext, projectId: string, pageId: string, input: { kind: string; position?: number }) {
    if (!(SECTION_KINDS as readonly string[]).includes(input.kind)) throw new Blocked("That kind of section isn't available.");
    return withTenant(ctx, async (tx) => {
      const page = await tx.page.findFirst({ where: { id: pageId, projectId } });
      if (!page) throw new NotFound("Page not found.");
      const section = await tx.pageSection.create({ data: { workspaceId: ctx.workspaceId, pageId, kind: input.kind, position: 0, contentJson: defaultContent(input.kind) as object } });
      await this.insertAt(tx, pageId, section.id, input.position);
      await recordChange(tx, ctx, projectId, { area: areaOf(page.title, input.kind), summary: `${KIND_LABEL[input.kind] ?? input.kind} section added` });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "section.added", targetType: "section", targetId: section.id, detail: { kind: input.kind, pageId } });
      return tx.pageSection.findUniqueOrThrow({ where: { id: section.id } });
    });
  }

  remove(ctx: RequestContext, projectId: string, sectionId: string) {
    return withTenant(ctx, async (tx) => {
      const s = await this.find(tx, projectId, sectionId);
      await tx.pageSection.delete({ where: { id: sectionId } }); // claims and suggestions cascade
      const order = await this.renumber(tx, s.pageId);
      await recordChange(tx, ctx, projectId, { area: areaOf(s.page.title, s.kind), summary: `${KIND_LABEL[s.kind] ?? s.kind} section deleted` });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "section.deleted", targetType: "section", targetId: sectionId, detail: { kind: s.kind, pageId: s.pageId } });
      return { removed: sectionId, order };
    });
  }

  /** Copies content right after the original. Claims are not copied. */
  duplicate(ctx: RequestContext, projectId: string, sectionId: string) {
    return withTenant(ctx, async (tx) => {
      const s = await this.find(tx, projectId, sectionId);
      const copy = await tx.pageSection.create({ data: { workspaceId: ctx.workspaceId, pageId: s.pageId, kind: s.kind, position: 0, contentJson: s.contentJson as object, missingFactsJson: s.missingFactsJson as object } });
      await this.insertAt(tx, s.pageId, copy.id, s.position + 1);
      await recordChange(tx, ctx, projectId, { area: areaOf(s.page.title, s.kind), summary: `${KIND_LABEL[s.kind] ?? s.kind} section duplicated` });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "section.duplicated", targetType: "section", targetId: copy.id, detail: { from: sectionId } });
      return tx.pageSection.findUniqueOrThrow({ where: { id: copy.id } });
    });
  }

  /** Swaps with the neighbour. No-op at the ends. Returns the new order. */
  move(ctx: RequestContext, projectId: string, sectionId: string, direction: "up" | "down") {
    return withTenant(ctx, async (tx) => {
      const s = await this.find(tx, projectId, sectionId);
      const list = await tx.pageSection.findMany({ where: { pageId: s.pageId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } });
      const i = list.findIndex((x) => x.id === sectionId);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return { order: await this.renumber(tx, s.pageId) };
      [list[i], list[j]] = [list[j]!, list[i]!];
      const order = await this.writeOrder(tx, list.map((x) => x.id));
      await recordChange(tx, ctx, projectId, { area: areaOf(s.page.title, s.kind), summary: `${KIND_LABEL[s.kind] ?? s.kind} section moved ${direction}` });
      return { order };
    });
  }

  private async find(tx: Tx, projectId: string, sectionId: string) {
    const s = await tx.pageSection.findFirst({ where: { id: sectionId, page: { projectId } }, include: { page: true } });
    if (!s) throw new NotFound("Section not found.");
    return s;
  }

  private async insertAt(tx: Tx, pageId: string, id: string, position?: number) {
    const others = await tx.pageSection.findMany({ where: { pageId, id: { not: id } }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } });
    const at = position === undefined || position === null ? others.length : Math.max(0, Math.min(others.length, Math.trunc(position)));
    const ids = others.map((o) => o.id);
    ids.splice(at, 0, id);
    return this.writeOrder(tx, ids);
  }

  private async renumber(tx: Tx, pageId: string) {
    const list = await tx.pageSection.findMany({ where: { pageId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } });
    return this.writeOrder(tx, list.map((x) => x.id));
  }

  private async writeOrder(tx: Tx, ids: string[]) {
    for (let i = 0; i < ids.length; i++) await tx.pageSection.update({ where: { id: ids[i]! }, data: { position: i } });
    return ids.map((id, position) => ({ id, position }));
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const areaOf = (pageTitle: string, kind: string) => `${pageTitle} › ${KIND_LABEL[kind] ?? kind}`;

function summariseOthers(fields: string[]): string {
  const names: Record<string, string> = { items: "Items", cta: "Button", layout: "Layout", background: "Background", imageAssetId: "Image", imageAlt: "Image description", imageDecorative: "Image description" };
  const labels = [...new Set(fields.map((f) => names[f] ?? f))];
  return `${labels.join(", ")} changed`;
}

function changedPaths(a: unknown, b: unknown, path = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => changedPaths((a as any)[k], (b as any)[k], path ? `${path}.${k}` : k));
}
