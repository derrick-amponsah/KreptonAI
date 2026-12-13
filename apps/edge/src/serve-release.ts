import type { Env, HostEntry } from "./env";

/**
 * Serves an immutable release file. If the primary origin can't be reached,
 * falls back to the recovery-region replica so published pages keep working (design review 9.4).
 */
export async function serveRelease(url: URL, entry: HostEntry, env: Env): Promise<Response> {
  const page = url.pathname === "/" ? "index" : url.pathname.replace(/^\/|\/$/g, "").replace(/[^a-z0-9-]/g, "");
  const key = `${entry.snapshotKey}${page}.html`;
  for (const origin of [env.PRIMARY_ORIGIN, env.REPLICA_ORIGIN]) {
    try {
      const res = await fetch(`${origin}/${key}`, { cf: { cacheEverything: true, cacheTtl: 31536000 } } as RequestInit);
      if (res.ok) return new Response(res.body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
      if (res.status === 404) return new Response("Page not found.", { status: 404 });
    } catch {
      // try the next origin
    }
  }
  return new Response("This site is temporarily unavailable. Please try again shortly.", { status: 503 });
}
