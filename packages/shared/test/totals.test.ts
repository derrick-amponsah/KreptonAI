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
  it("takes a percent discount off the subtotal before delivery and tax", () => {
    const t = computeTotals(lines, 2000n, [{ label: "VAT and levies", basisPoints: 350 }], { code: "TEN", kind: "percent", percentBp: 1000 });
    expect(t.discount?.amount.amountMinor).toBe(1050n);
    // taxable = 10500 - 1050 + 2000 = 11450; tax 3.5% = 400.75 -> 401
    expect(t.taxes[0].amount.amountMinor).toBe(401n);
    expect(t.total.amountMinor).toBe(11851n);
  });
  it("rounds a percent discount half up", () => {
    // 10500 * 0.0005% ... 10500 * 5bp = 5.25 -> 5 ; 10500 * 15bp = 15.75 -> 16 ; 10 * 5000bp on odd subtotal
    const odd = [{ productId: "p", name: "X", unitPriceMinor: 5n, currency: "GHS" as const, quantity: 1 }];
    const t = computeTotals(odd, 0n, [], { code: "HALF", kind: "percent", percentBp: 5000 });
    expect(t.discount?.amount.amountMinor).toBe(3n); // 2.5 rounds up
    expect(t.total.amountMinor).toBe(2n);
  });
  it("caps a fixed discount at the subtotal", () => {
    const t = computeTotals(lines, 2000n, [], { code: "BIG", kind: "fixed", amountMinor: 99999n });
    expect(t.discount?.amount.amountMinor).toBe(10500n);
    expect(t.total.amountMinor).toBe(2000n); // delivery still charged
  });
  it("leaves totals unchanged and has no discount line without a code", () => {
    const t = computeTotals(lines, 2000n, []);
    expect(t.discount).toBeUndefined();
    expect(t.total.amountMinor).toBe(12500n);
  });
});
