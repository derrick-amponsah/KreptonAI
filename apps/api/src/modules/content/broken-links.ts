import type { SectionContent } from "@krepton/shared";

interface PageWithSections {
  slug: string;
  title: string;
  sections: { id: string; contentJson: unknown }[];
}

/** Finds calls to action that link to a page that no longer exists (EDT-03). */
export function findBrokenLinks(pages: PageWithSections[]) {
  const slugs = new Set(pages.map((p) => p.slug));
  const broken: { pageTitle: string; sectionId: string; target: string }[] = [];
  for (const p of pages) {
    for (const s of p.sections) {
      const cta = (s.contentJson as SectionContent).cta;
      if (cta?.action === "link" && cta.target?.startsWith("/") && !slugs.has(cta.target.slice(1) || "home")) {
        broken.push({ pageTitle: p.title, sectionId: s.id, target: cta.target });
      }
    }
  }
  return broken;
}
