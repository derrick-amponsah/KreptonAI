import { addMoney, applyBasisPoints, money, multiplyMoney, type Currency, type Money } from "../money";

export interface BasketLine {
  productId: string;
  variantId?: string | null;
  variantName?: string | null;
  name: string;
  unitPriceMinor: bigint;
  currency: Currency;
  quantity: number;
}

export interface TaxRule {
  label: string; // e.g. "VAT", "NHIL" — supplied by the merchant, never assumed
  basisPoints: number;
}

/** A validated discount to apply to the subtotal, before delivery and tax. */
export interface DiscountInput {
  code: string;
  kind: "percent" | "fixed";
  percentBp?: number | null;
  amountMinor?: bigint | null;
}

export interface Totals {
  currency: Currency;
  subtotal: Money;
  delivery: Money;
  taxes: { label: string; amount: Money }[];
  total: Money;
  /** Only present when a discount code was applied. */
  discount?: { code: string; amount: Money };
}

/** Computes the full breakdown shown before payment (KRE-SHP-02). Throws on mixed currencies. */
export function computeTotals(lines: BasketLine[], deliveryMinor: bigint, taxRules: TaxRule[], discountInput?: DiscountInput | null): Totals {
  if (lines.length === 0) throw new Error("Your basket is empty.");
  const currency = lines[0].currency;
  if (lines.some((l) => l.currency !== currency)) {
    throw new Error("Your basket has items in more than one currency. Remove items so all prices use one currency.");
  }
  const subtotal = lines.reduce(
    (sum, l) => addMoney(sum, multiplyMoney(money(l.unitPriceMinor, currency), l.quantity)),
    money(0, currency),
  );
  const delivery = money(deliveryMinor, currency);
  let discount: Totals["discount"];
  let discounted = subtotal;
  if (discountInput) {
    let off = discountInput.kind === "percent"
      ? applyBasisPoints(subtotal, discountInput.percentBp ?? 0).amountMinor
      : discountInput.amountMinor ?? 0n;
    if (off > subtotal.amountMinor) off = subtotal.amountMinor; // never below zero
    if (off < 0n) off = 0n;
    discount = { code: discountInput.code, amount: money(off, currency) };
    discounted = money(subtotal.amountMinor - off, currency);
  }
  const taxable = addMoney(discounted, delivery);
  const taxes = taxRules.map((r) => ({ label: r.label, amount: applyBasisPoints(taxable, r.basisPoints) }));
  const total = taxes.reduce((sum, t) => addMoney(sum, t.amount), taxable);
  return discount ? { currency, subtotal, delivery, taxes, total, discount } : { currency, subtotal, delivery, taxes, total };
}
