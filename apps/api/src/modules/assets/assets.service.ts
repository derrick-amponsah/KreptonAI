import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { Blocked, NotFound } from "@krepton/shared";
import type { RequestContext } from "../../common/request-context";
import { StorageService } from "./storage.service";

const ALLOWED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;

@Injectable()
export class AssetsService {
  constructor(private readonly storage: StorageService) {}

  /** Image upload with alt text or "decorative" (KRE-EDT-02). Returns a short-lived upload link. */
  createUpload(ctx: RequestContext, projectId: string, i: { fileName: string; mimeType: string; bytes: number; altText?: string; isDecorative?: boolean }) {
    if (!ALLOWED.includes(i.mimeType)) throw new Blocked("Upload a PNG, JPG or WebP image.");
    if (i.bytes > MAX_BYTES) throw new Blocked("Images must be 8 MB or smaller.");
    if (!i.isDecorative && !i.altText?.trim()) throw new Blocked("Describe the image for people who can't see it, or mark it as decorative.");
    return withTenant(ctx, async (tx) => {
      const key = this.storage.key(ctx.workspaceId, projectId, i.fileName);
      const asset = await tx.asset.create({ data: { workspaceId: ctx.workspaceId, projectId, storageKey: key, mimeType: i.mimeType, bytes: i.bytes, altText: i.altText, isDecorative: !!i.isDecorative } });
      return { asset, uploadUrl: await this.storage.uploadUrl(key, i.mimeType) };
    });
  }

  /** Signed link issued only after the access checks pass; RLS hides other projects' assets. */
  link(ctx: RequestContext, assetId: string) {
    return withTenant(ctx, async (tx) => {
      const a = await tx.asset.findUnique({ where: { id: assetId } });
      if (!a) throw new NotFound("That file");
      return { url: await this.storage.downloadUrl(a.storageKey) };
    });
  }
}
