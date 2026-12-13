// Money is always stored in minor units (pesewas for GHS) with an explicit currency.
// Never use floating point for money. (KRE-SHP-02, DB-04)
/** Currencies a store can sell in. All use 100 minor units to the major unit. Keep in step with apps/web/lib/currency.ts. */
export const CURRENCY_CODES = ["GHS", "USD", "GBP", "EUR", "NGN", "KES", "ZAR", "CAD", "AUD"] as const;
export type Currency = (typeof CURRENCY_CODES)[number];
/** Currencies the payment provider (Paystack) can charge. Others can be shown on a shop but not paid for online. */
export const PAYABLE_CURRENCIES: readonly Currency[] = ["GHS", "USD", "NGN", "KES", "ZAR"];

export interface Money {
  amountMinor: bigint;
  currency: Currency;
}

export function money(amountMinor: bigint | number, currency: Currency): Money {
  return { amountMinor: BigInt(amountMinor), currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot add ${a.currency} and ${b.currency}: one currency per order`);
  }
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function multiplyMoney(m: Money, quantity: number): Money {
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error("Quantity must be a whole number");
  return { amountMinor: m.amountMinor * BigInt(quantity), currency: m.currency };
}

/** Applies a rate in basis points (1% = 100 bp), rounding half up to the nearest minor unit. */
export function applyBasisPoints(m: Money, basisPoints: number): Money {
  const scaled = m.amountMinor * BigInt(basisPoints);
  const rounded = (scaled + 5000n) / 10000n;
  return { amountMinor: rounded, currency: m.currency };
}

export function formatMoney(m: Money): string {
  const major = m.amountMinor / 100n;
  const minor = (m.amountMinor % 100n).toString().padStart(2, "0");
  return `${m.currency} ${major.toLocaleString("en-GH")}.${minor}`;
}
