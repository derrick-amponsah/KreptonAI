import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { countBlockingClaims } from "@krepton/domain";
import { PLACEHOLDER, type SectionContent } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";

export interface Check {
  id: string;
  label: string;
  status: "passed" | "needs_attention" | "not_enabled";
  detail: string;
  blocking: boolean;
}

/** Pre-publish checklist (KRE-PRE-01, PRE-02, PRE-03, PRE-05). */
@Injectable()
export class PrepublishChecksService {
  run(ctx: RequestContext, projectId: string): Promise<Check[]> {
    return withTenant(ctx, async (tx) => {
      const project = await tx.project.findUniqueOrThrow({ where: { id: projectId }, include: { brief: true, storeSettings: true, contactLinks: true } });
      const pages = await tx.page.findMany({ where: { projectId }, include: { sections: true } });
      const claims = await countBlockingClaims(tx, projectId);
      const text = JSON.stringify(pages.map((p) => p.sections.map((s) => s.contentJson as SectionContent)));
      const placeholders = [...text.matchAll(PLACEHOLDER)].length;
      const wa = project.contactLinks.find((c) => c.kind === "whatsapp");
      const checks: Check[] = [
        { id: "pages", label: "Your site has pages", status: pages.length ? "passed" : "needs_attention", detail: pages.length ? `${pages.length} pages will go live` : "Generate a draft or add a page", blocking: pages.length === 0 },
        { id: "claims", label: "AI details are confirmed", status: claims ? "needs_attention" : "passed", detail: claims ? `${claims} item(s) like prices or hours need your confirmation` : "Nothing unconfirmed", blocking: claims > 0 },
        { id: "placeholders", label: "No placeholders left", status: placeholders ? "needs_attention" : "passed", detail: placeholders ? `${placeholders} placeholder(s) to fill in` : "All filled in", blocking: placeholders > 0 },
      ];
      if (project.brief?.mainAction === "whatsapp") {
        checks.push({ id: "main_action", label: "Main button works", status: wa?.verifiedAt ? "passed" : "needs_attention", detail: wa?.verifiedAt ? "Opens your verified WhatsApp number" : "Verify your WhatsApp number", blocking: !wa?.verifiedAt });
      }
      if (project.type === "store") {
        const ready = !!project.storeSettings?.providerAccountRef;
        checks.push({ id: "store", label: "Store checkout", status: ready ? "passed" : "needs_attention", detail: ready ? "Payments connected" : "Connect a payment provider before checkout can go live", blocking: false });
      } else {
        checks.push({ id: "store", label: "Store checkout", status: "not_enabled", detail: "No store on this site", blocking: false });
      }
      return checks;
    });
  }
}
