import { Injectable } from "@nestjs/common";
import { systemDb } from "@krepton/db";
import { findPublicSite } from "../../common/public-site";
import { StorageService } from "../assets/storage.service";

/**
 * The public storefront (Figma screen 9 "Live site"). No sign-in: the site is found by its
 * hosted subdomain (or custom domain), and only live, public sites answer.
 * Returns only what a shopper may see: published products, prices and whether checkout is open.
 */
@Injectable()
export class PublicStoreService {
  constructor(private readonly storage: StorageService) {}

  async store(siteAddress: string) {
    const addr = await findPublicSite(siteAddress);
    const [project, brief, settings, products, whatsapp] = await Promise.all([
      systemDb.project.findUnique({ where: { id: addr.projectId }, select: { name: true } }),
      systemDb.brief.findUnique({ where: { projectId: addr.projectId } }),
      systemDb.storeSettings.findUnique({ where: { projectId: addr.projectId } }),
      systemDb.product.findMany({ where: { projectId: addr.projectId, state: "published" }, orderBy: { name: "asc" } }),
      systemDb.contactLink.findFirst({ where: { projectId: addr.projectId, kind: "whatsapp", verifiedAt: { not: null } } }),
    ]);

    const variants = await systemDb.productVariant.findMany({ where: { productId: { in: products.map((p) => p.id) } }, orderBy: { position: "asc" } });
    const images = await systemDb.asset.findMany({ where: { id: { in: products.flatMap((p) => (p.imageAssetId ? [p.imageAssetId] : [])) } } });
    const imageFor = async (assetId: string | null) => {
      const a = assetId ? images.find((x) => x.id === assetId) : undefined;
      if (!a) return null;
      try {
        return { url: await this.storage.downloadUrl(a.storageKey), alt: a.isDecorative ? "" : a.altText ?? "" };
      } catch {
        return null;
      }
    };

    const facts = (brief?.factsJson ?? {}) as { hours?: string };
    let checkout: { open: boolean; message?: string };
    if (!settings?.checkoutEnabled || !settings.providerAccountRef) checkout = { open: false, message: "This shop isn't taking online payments yet." };
    else if (settings.checkoutPaused) checkout = { open: false, message: "Checkout is paused for a moment." };
    else checkout = { open: true };

    return {
      subdomain: addr.subdomain,
      businessName: brief?.businessName ?? project?.name ?? addr.subdomain,
      tagline: brief?.purpose ?? null,
      audience: brief?.audience ?? null,
      hours: facts.hours ?? null,
      whatsapp: whatsapp?.value ?? null,
      currency: settings?.currency ?? products[0]?.currency ?? "GHS",
      deliveryChargeMinor: (settings?.deliveryChargeMinor ?? 0n).toString(),
      checkout,
      products: await Promise.all(
        products.map(async (p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          priceMinor: p.priceMinor.toString(),
          currency: p.currency,
          available: p.availability === "available" && (p.stock === null || p.stock > 0),
          stock: p.stock,
          image: await imageFor(p.imageAssetId),
          variants: variants.filter((v) => v.productId === p.id).map((v) => ({ id: v.id, optionName: v.optionName, name: v.name, stock: v.stock, priceDeltaMinor: v.priceDeltaMinor.toString() })),
        })),
      ),
    };
  }
}
