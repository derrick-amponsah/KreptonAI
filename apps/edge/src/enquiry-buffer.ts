import type { Env } from "./env";

/**
 * Sends the enquiry to the API. If the API is down, stores it durably in edge KV first and
 * confirms only after that write succeeds; it's delivered later (ENQ-05). No false confirmations.
 */
export async function handleEnquiry(req: Request, env: Env, host: string): Promise<Response> {
  const form = await req.formData();
  if (form.get("website")) return thanks(); // honeypot: silently drop bots
  const body = { name: String(form.get("name") ?? ""), contact: String(form.get("contact") ?? ""), message: String(form.get("message") ?? ""), dedupeKey: crypto.randomUUID() };
  try {
    const res = await fetch(`${env.API_ORIGIN}/public/enquiries`, { method: "POST", headers: { "content-type": "application/json", "x-site-host": host }, body: JSON.stringify(body) });
    if (res.ok) return thanks();
    if (res.status < 500) return new Response("Please check your details and try again.", { status: 400 });
  } catch {
    // fall through to the buffer
  }
  try {
    await env.ENQUIRY_BUFFER.put(`enq:${body.dedupeKey}`, JSON.stringify({ host, body }), { expirationTtl: 60 * 60 * 24 * 14 });
    return thanks();
  } catch {
    return new Response("We couldn't send your enquiry. Please try again or use WhatsApp.", { status: 503 });
  }
}

export async function flushEnquiryBuffer(env: Env) {
  const list = await env.ENQUIRY_BUFFER.list({ prefix: "enq:" });
  for (const k of list.keys) {
    const item = await env.ENQUIRY_BUFFER.get<{ host: string; body: object }>(k.name, "json");
    if (!item) continue;
    const res = await fetch(`${env.API_ORIGIN}/public/enquiries`, { method: "POST", headers: { "content-type": "application/json", "x-site-host": item.host }, body: JSON.stringify(item.body) }).catch(() => null);
    if (res?.ok) await env.ENQUIRY_BUFFER.delete(k.name); // the API dedupes on dedupeKey
  }
}

function thanks() {
  return new Response("<!doctype html><meta name=viewport content='width=device-width'><p>Thank you. Your enquiry was received.</p>", { headers: { "content-type": "text/html" } });
}
