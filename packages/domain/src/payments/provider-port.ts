// Every payment provider sits behind this interface, so the provider decision (D05)
// stays reversible. Adapters live next to this file.

export interface StartChargeInput {
  reference: string; // our provider_reference, unique per attempt
  idempotencyKey: string; // sent to the provider so a repeated request isn't charged twice
  amountMinor: bigint;
  currency: string;
  email?: string;
  mobileMoney?: { phone: string; network: "mtn" | "telecel" | "airteltigo" };
  merchantAccountRef: string;
}

export type ProviderStatus = "pending" | "succeeded" | "failed" | "expired";

export interface ProviderEvent {
  providerEventId: string;
  reference: string;
  status: ProviderStatus;
  amountMinor: bigint;
  currency: string;
}

export interface PaymentProvider {
  readonly name: string;
  startCharge(input: StartChargeInput): Promise<{ status: ProviderStatus; displayText?: string }>;
  /** Used by reconciliation when no webhook arrives (PAY-06). */
  fetchStatus(reference: string): Promise<ProviderEvent | null>;
  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean;
  parseWebhook(rawBody: Buffer): ProviderEvent;
  refund(reference: string, amountMinor: bigint): Promise<{ accepted: boolean }>;
}
