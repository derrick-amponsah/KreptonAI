import { addMoney, applyBasisPoints, money, multiplyMoney, type Currency, type Money } from "../money";

export interface BasketLine {
  productId: string;
  name: string;
  unitPriceMinor: bigint;
  currency: Currency;
  quantity: number;
}

export interface TaxRule {
  label: string; // e.g. "VAT", "NHIL" — supplied by the merchant, never assumed
  basisPoints: number;
}

export interface Totals {
  currency: Currency;
  subtotal: Money;
  delivery: Money;
  taxes: { label: string; amount: Money }[];
  total: Money;
}

/** Computes the full breakdown shown before payment (KRE-SHP-02). Throws on mixed currencies. */
export function computeTotals(lines: BasketLine[], deliveryMinor: bigint, taxRules: TaxRule[]): Totals {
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
  const taxable = addMoney(subtotal, delivery);
  const taxes = taxRules.map((r) => ({ label: r.label, amount: applyBasisPoints(taxable, r.basisPoints) }));
  const total = taxes.reduce((sum, t) => addMoney(sum, t.amount), taxable);
  return { currency, subtotal, delivery, taxes, total };
}
