import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider, ProviderEvent, ProviderStatus, StartChargeInput } from "./provider-port";

// Example adapter. Confirm endpoints, field names and idempotency support with the
// chosen provider before production (decision D05). Keep provider details in this file only.
const BASE = process.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";

function mapStatus(s: string): ProviderStatus {
  if (s === "success") return "succeeded";
  if (s === "failed" || s === "reversed") return "failed";
  if (s === "abandoned") return "expired";
  return "pending";
}

async function call(path: string, init: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok && res.status !== 404) throw new Error(`Payment provider error ${res.status}`);
  return res.status === 404 ? null : res.json();
}

export const paystackAdapter: PaymentProvider = {
  name: "paystack",

  async startCharge(i: StartChargeInput) {
    const body = {
      reference: i.reference,
      amount: Number(i.amountMinor),
      currency: i.currency,
      email: i.email ?? "customer@example.com",
      subaccount: i.merchantAccountRef,
      mobile_money: i.mobileMoney ? { phone: i.mobileMoney.phone, provider: i.mobileMoney.network } : undefined,
    };
    const json = await call("/charge", { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": i.idempotencyKey } });
    return { status: mapStatus(json?.data?.status ?? "pending"), displayText: json?.data?.display_text };
  },

  async fetchStatus(reference: string): Promise<ProviderEvent | null> {
    const json = await call(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" });
    if (!json?.data) return null;
    return {
      providerEventId: `verify:${json.data.id}:${json.data.status}`,
      reference,
      status: mapStatus(json.data.status),
      amountMinor: BigInt(json.data.amount),
      currency: json.data.currency,
    };
  },

  verifyWebhook(rawBody, headers) {
    const sig = headers["x-paystack-signature"];
    if (typeof sig !== "string") return false;
    const expected = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY ?? "").update(rawBody).digest("hex");
    return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  },

  parseWebhook(rawBody): ProviderEvent {
    const e = JSON.parse(rawBody.toString("utf8"));
    return {
      providerEventId: `${e.event}:${e.data.id}`,
      reference: e.data.reference,
      status: mapStatus(e.data.status),
      amountMinor: BigInt(e.data.amount),
      currency: e.data.currency,
    };
  },

  async refund(reference, amountMinor) {
    const json = await call("/refund", { method: "POST", body: JSON.stringify({ transaction: reference, amount: Number(amountMinor) }) });
    return { accepted: !!json?.status };
  },
};
