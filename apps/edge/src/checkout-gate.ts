import type { Env } from "./env";

/**
 * Checkout needs the primary database. If the API can't be reached, show a clear
 * "paused" message instead of taking a payment that can't be recorded (design review 9.4).
 */
export async function proxyCheckout(req: Request, env: Env, host: string): Promise<Response> {
  const url = new URL(req.url);
  const target = `${env.API_ORIGIN}/public/checkout${url.pathname.replace("/_krepton/checkout", "")}`;
  try {
    const res = await fetch(target, { method: req.method, headers: { "content-type": "application/json", "x-site-host": host }, body: req.method === "GET" ? undefined : await req.text() });
    if (res.status >= 500) throw new Error("upstream");
    return res;
  } catch {
    return Response.json({ code: "checkout_paused", message: "Checkout is paused for a moment. Contact the shop on WhatsApp to order." }, { status: 503 });
  }
}
