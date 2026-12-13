import type { PaymentProvider } from "./provider-port";
import { paystackAdapter } from "./paystack-adapter";

const providers: Record<string, PaymentProvider> = { paystack: paystackAdapter };

export function paymentProvider(name = process.env.PAYMENT_PROVIDER ?? "paystack"): PaymentProvider {
  const p = providers[name];
  if (!p) throw new Error(`Payment provider "${name}" is not configured`);
  return p;
}

/** Tests register a fake provider here. */
export function registerPaymentProvider(p: PaymentProvider) {
  providers[p.name] = p;
}
