import { systemDb } from "@krepton/db";
import { NotFound } from "@krepton/shared";

/** Resolves a public site by its hosted subdomain or custom domain. Only live, public sites. */
export async function findPublicSite(host: string) {
  const h = (host ?? "").toLowerCase();
  const addr =
    (await systemDb.siteAddress.findUnique({ where: { subdomain: h.split(".")[0] } })) ??
    (await systemDb.domain.findUnique({ where: { hostname: h } }).then((d) =>
      d && d.state === "active" ? systemDb.siteAddress.findUnique({ where: { projectId: d.projectId } }) : null,
    ));
  if (!addr || addr.visibility !== "public" || !addr.servedReleaseId) throw new NotFound("That site");
  return addr;
}
