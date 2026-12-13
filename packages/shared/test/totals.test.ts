import { describe, expect, it } from "vitest";
import { computeTotals } from "../src/checkout/totals";

describe("computeTotals", () => {
  const lines = [
    { productId: "p1", name: "Jollof", unitPriceMinor: 6500n, currency: "GHS" as const, quantity: 1 },
    { productId: "p2", name: "Shito", unitPriceMinor: 4000n, currency: "GHS" as const, quantity: 1 },
  ];
  it("shows items, delivery and taxes before payment", () => {
    const t = computeTotals(lines, 2000n, [{ label: "VAT and levies", basisPoints: 350 }]);
    expect(t.subtotal.amountMinor).toBe(10500n);
    expect(t.taxes[0].amount.amountMinor).toBe(438n);
    expect(t.total.amountMinor).toBe(12938n);
  });
  it("blocks mixed-currency baskets", () => {
    expect(() =>
      computeTotals([...lines, { productId: "p3", name: "Gift", unitPriceMinor: 100n, currency: "USD", quantity: 1 }], 0n, []),
    ).toThrow(/more than one currency/);
  });
});
