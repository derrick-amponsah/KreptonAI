import type { Job } from "bullmq";
import { createHash } from "node:crypto";
import { systemDb } from "@krepton/db";
import { audit, setTargetRelease } from "@krepton/domain";
import { renderPage } from "../render/render-page";
import { putReleaseFile } from "../storage";
import { whatsappUrl } from "./whatsapp-url";

type Data = { userId: string; workspaceId: string; projectId: string; releaseId: string };

/**
 * Steps 1-3 of publishing (design review 9.1): build the snapshot under its own release folder,
 * verify every file, then set the target pointer and outbox event in ONE transaction.
 * Any failure leaves the previous release live.
 */
export async function publishBuildJob(job: Job<Data>) {
  const { projectId, releaseId, workspaceId, userId } = job.data;
  const release = await systemDb.release.findFirstOrThrow({ where: { id: releaseId, projectId, workspaceId } });
  try {
    const project = await systemDb.project.findUniqueOrThrow({ where: { id: projectId }, include: { pages: { orderBy: { navOrder: "asc" }, include: { sections: { orderBy: { position: "asc" } } } }, contactLinks: true, enquiryForms: true, address: true, domains: true } });
    const wa = project.contactLinks.find((c) => c.kind === "whatsapp" && c.verifiedAt);
    const phone = project.contactLinks.find((c) => c.kind === "phone" && c.verifiedAt);
    const form = project.enquiryForms.find((f) => f.enabled);
    const nav = project.pages.map((p) => ({ slug: p.slug, title: p.navLabel ?? p.title }));
    const manifest: Record<string, string> = {};
    for (const page of project.pages) {
      const html = renderPage(project.name, page, nav, { whatsappUrl: wa ? whatsappUrl(wa.value, wa.openingMessage) : undefined, phone: phone?.value, hasEnquiryForm: !!form, enquiryNotice: form?.noticeText,
        shopUrl: project.type === "store" ? `${process.env.WEB_PUBLIC_URL ?? "http://localhost:3000"}/shop/${encodeURIComponent(project.address!.subdomain)}` : undefined });
      if (html.includes("{{needs:")) throw new Error(`Placeholder left on page ${page.slug}`);
      const key = `${release.snapshotKey}${page.slug === "home" ? "index" : page.slug}.html`;
      await putReleaseFile(key, html);
      manifest[key] = createHash("sha256").update(html).digest("hex");
    }
    await putReleaseFile(`${release.snapshotKey}manifest.json`, JSON.stringify(manifest), "application/json");

    const hostnames = [`${project.address!.subdomain}.${process.env.HOSTED_DOMAIN ?? "krepton.site"}`, ...project.domains.filter((d) => d.state === "active").map((d) => d.hostname)];
    await systemDb.$transaction(async (tx) => {
      await setTargetRelease(tx, { workspaceId, projectId, releaseId, hostnames });
      await audit(tx, { workspaceId, projectId, actorId: userId, action: "site.published", targetType: "release", targetId: releaseId, detail: { version: release.version } });
    });
  } catch (err) {
    await systemDb.release.update({ where: { id: releaseId }, data: { state: "failed" } });
    throw err;
  }
}
