"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const cache = new Map<string, { url: string; at: number }>();
const TTL = 8 * 60 * 1000; // signed links last about 10 minutes

/** Fetches a short-lived link for an uploaded image. Returns undefined while loading or if it fails. */
export function useAssetUrl(projectId: string, assetId?: string, bust?: number) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!assetId) { setUrl(undefined); return; }
    const hit = cache.get(assetId);
    if (hit && Date.now() - hit.at < TTL) { setUrl(hit.url); return; }
    let alive = true;
    api<{ url: string }>(`/projects/${projectId}/assets/${assetId}/link`) // existing endpoint
      .then((r) => { cache.set(assetId, { url: r.url, at: Date.now() }); if (alive) setUrl(r.url); })
      .catch(() => { if (alive) setUrl(undefined); });
    return () => { alive = false; };
  }, [projectId, assetId, bust]);
  return url;
}
