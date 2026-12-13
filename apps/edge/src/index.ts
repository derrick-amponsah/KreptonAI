import type { Env, HostEntry } from "./env";
import { serveRelease } from "./serve-release";
import { handleEnquiry, flushEnquiryBuffer } from "./enquiry-buffer";
import { proxyCheckout } from "./checkout-gate";

/** Edge router for every published site (hosted subdomains and custom domains). */
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const host = url.hostname.toLowerCase();
    const entry = await env.HOSTS.get<HostEntry>(`host:${host}`, "json");
    if (!entry) return new Response("This site isn't available.", { status: 404 });

    if (url.pathname === "/_krepton/release") return new Response(entry.releaseId, { headers: { "cache-control": "no-store" } });
    if (url.pathname === "/_krepton/enquiry" && req.method === "POST") return handleEnquiry(req, env, host);
    if (url.pathname.startsWith("/_krepton/checkout")) return proxyCheckout(req, env, host);
    return serveRelease(url, entry, env);
  },

  async scheduled(_: ScheduledEvent, env: Env) {
    await flushEnquiryBuffer(env);
  },
};
