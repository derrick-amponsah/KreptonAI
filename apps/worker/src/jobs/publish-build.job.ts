import type { Job } from "bullmq";
import { createHash } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { systemDb } from "@krepton/db";
import { audit, setTargetRelease } from "@krepton/domain";
import { themeCss } from "@krepton/shared";
import { renderPage } from "../render/render-page";
import { putReleaseFile } from "../storage";
import { whatsappUrl } from "./whatsapp-url";

const s3 = new S3Client({
  region: process.env.S3_REGION ?? "af-south-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: !!process.env.S3_ENDPOINT,
  credentials: process.env.S3_ACCESS_KEY ? { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY! } : undefined,
});
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Copies an uploaded image from the private bucket into the release folder (binary-safe) so the site is self-contained. */
async function copyAssetToRelease(storageKey: string, releaseKey: string, mimeType: string): Promise<Buffer> {
  const got = await s3.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET_PRIVATE ?? "krepton-private", Key: storageKey }));
  const body = Buffer.from(await got.Body!.transformToByteArray());
  for (const Bucket of [process.env.S3_BUCKET_RELEASES, process.env.S3_BUCKET_RELEASES_REPLICA]) {
    if (!Bucket) continue;
    await s3.send(new PutObjectCommand({ Bucket, Key: releaseKey, Body: body, ContentType: mimeType, CacheControl: "public, max-age=31536000, immutable" }));
  }
  return body;
}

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

    // Images referenced by any section are copied into this release; pages link to /assets/<id>.<ext>.
    const wanted = new Set<string>();
    for (const p of project.pages) for (const sec of p.sections) { const id = (sec.contentJson as { imageAssetId?: unknown } | null)?.imageAssetId; if (typeof id === "string" && id) wanted.add(id); }
    const assetUrls: Record<string, string> = {};
    if (wanted.size) {
      const assets = await systemDb.asset.findMany({ where: { id: { in: [...wanted] }, projectId } });
      for (const a of assets) {
        const ext = EXT[a.mimeType];
        if (!ext) continue;
        const name = `assets/${a.id}.${ext}`;
        const bytes = await copyAssetToRelease(a.storageKey, `${release.snapshotKey}${name}`, a.mimeType);
        manifest[`${release.snapshotKey}${name}`] = createHash("sha256").update(bytes).digest("hex");
        assetUrls[a.id] = `/${name}`;
      }
    }
    for (const page of project.pages) {
      const html = renderPage(project.name, page, nav, { assetUrls, whatsappUrl: wa ? whatsappUrl(wa.value, wa.openingMessage) : undefined, whatsappDisplay: wa?.value, phone: phone?.value, hasEnquiryForm: !!form, enquiryNotice: form?.noticeText, themeCss: themeCss(project.themeJson),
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
