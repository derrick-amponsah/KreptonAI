"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/** Shared product types and helpers for the Products list and the product edit page. */

export type Variant = { id?: string; optionName: string; name: string; stock: number; priceDeltaMinor?: string | number | null };
export type ProductImage = { id?: string; assetId: string; position?: number; url?: string };
export type Collection = { id: string; name: string; productCount?: number };

export type Product = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: string;
  currency: string;
  availability: "available" | "unavailable";
  state: "draft" | "published" | "removed";
  stock?: number | null;
  imageAssetId?: string | null;
  // CONTRACT: product.extra (absent until the backend adds them)
  costMinor?: string | null;
  variants?: Variant[];
  images?: ProductImage[];
  collections?: { id: string; name: string }[];
  soldThisMonth?: number | null;
};

export type TaxRule = { label: string; basisPoints: number };
export type StoreSettings = {
  currency: string;
  deliveryChargeMinor: string;
  provider: string | null;
  providerAccountRef: string | null;
  checkoutEnabled: boolean;
  checkoutPaused?: boolean;
  taxRulesJson?: TaxRule[] | null;
} | null;

export const LOW_STOCK = 5;
/** A draft made from a dropped photo has no price yet; this marks it. The edit page shows it empty. */
export const PLACEHOLDER_PRICE = "1";

/** Units on hand: the sum of variant stock, else the product stock. Null means stock isn't tracked. */
export function unitsOf(p: Pick<Product, "stock" | "variants">): number | null {
  if (p.variants && p.variants.length) return p.variants.reduce((n, v) => n + (Number(v.stock) || 0), 0);
  return typeof p.stock === "number" ? p.stock : null;
}

export function isLowStock(p: Product): boolean {
  const u = unitsOf(p);
  return p.state === "published" && u !== null && u <= LOW_STOCK;
}

export type StatusKind = "active" | "low" | "out" | "draft" | "hidden";
export function statusOf(p: Product): StatusKind {
  if (p.state !== "published") return "draft";
  if (p.availability === "unavailable") return "hidden";
  const u = unitsOf(p);
  if (u !== null && u === 0) return "out";
  if (u !== null && u <= LOW_STOCK) return "low";
  return "active";
}

export function variantsSummary(p: Product): string | null {
  const vs = p.variants ?? [];
  if (!vs.length) return null;
  const opt = (vs[0]!.optionName || "option").trim().toLowerCase();
  const plural = vs.length === 1 ? opt : /s$/.test(opt) ? opt : `${opt}s`;
  return `${vs.length} ${plural}`;
}

export function toMinor(v: string | number | null | undefined): bigint {
  try { return v === null || v === undefined || v === "" ? 0n : BigInt(v); } catch { return 0n; }
}

/** Reads the cover photo address for a product: from images (contract) or the cover asset link. */
const linkCache = new Map<string, string>();
export function useCoverUrl(projectId: string, p: Pick<Product, "images" | "imageAssetId"> | undefined): string | null {
  const direct = p?.images?.length ? p.images[0]!.url ?? null : null;
  const assetId = p?.images?.length ? p.images[0]!.assetId : p?.imageAssetId ?? null;
  const [url, setUrl] = useState<string | null>(direct ?? (assetId ? linkCache.get(assetId) ?? null : null));
  useEffect(() => {
    if (direct) { setUrl(direct); return; }
    if (!assetId) { setUrl(null); return; }
    const hit = linkCache.get(assetId);
    if (hit) { setUrl(hit); return; }
    let live = true;
    api<{ url: string }>(`/projects/${projectId}/assets/${assetId}/link`)
      .then((r) => { linkCache.set(assetId, r.url); if (live) setUrl(r.url); })
      .catch(() => { if (live) setUrl(null); });
    return () => { live = false; };
  }, [projectId, assetId, direct]);
  return url;
}

export async function assetLink(projectId: string, assetId: string): Promise<string | null> {
  const hit = linkCache.get(assetId);
  if (hit) return hit;
  try {
    const r = await api<{ url: string }>(`/projects/${projectId}/assets/${assetId}/link`);
    linkCache.set(assetId, r.url);
    return r.url;
  } catch { return null; }
}

/** Upload a photo: POST /assets for the record and signed address, then PUT the file bytes. */
export async function uploadPhoto(projectId: string, file: File, alt: { altText?: string; isDecorative?: boolean }): Promise<{ assetId: string; url: string }> {
  const mimeType = file.type || "image/jpeg";
  const res = await api<{ asset: { id: string }; uploadUrl: string }>(`/projects/${projectId}/assets`, {
    method: "POST",
    body: JSON.stringify({ fileName: file.name, mimeType, bytes: file.size, ...alt }),
  });
  const put = await fetch(res.uploadUrl, { method: "PUT", headers: { "Content-Type": mimeType }, body: file });
  if (!put.ok) throw new Error("We couldn't upload that photo. Try again.");
  const url = (await assetLink(projectId, res.asset.id)) ?? URL.createObjectURL(file);
  return { assetId: res.asset.id, url };
}

/** "IMG_2043-big.jpg" becomes "IMG 2043 big". */
export function nameFromFile(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || "New product";
}

/** Collections are a contract endpoint; null means it isn't available yet. */
export async function loadCollections(projectId: string): Promise<Collection[] | null> {
  try {
    // CONTRACT: collections
    const r = await api<Collection[]>(`/projects/${projectId}/collections`);
    return Array.isArray(r) ? r : null;
  } catch { return null; }
}
export async function createCollection(projectId: string, name: string): Promise<Collection> {
  // CONTRACT: collections
  return api<Collection>(`/projects/${projectId}/collections`, { method: "POST", body: JSON.stringify({ name }) });
}
