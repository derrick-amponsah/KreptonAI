import { describe, expect, it } from "vitest";
import { addMoney, applyBasisPoints, formatMoney, money } from "../src/money";

describe("money", () => {
  it("adds amounts in the same currency", () => {
    expect(addMoney(money(6500, "GHS"), money(4000, "GHS")).amountMinor).toBe(10500n);
  });
  it("refuses to add different currencies", () => {
    expect(() => addMoney(money(1, "GHS"), money(1, "USD"))).toThrow(/one currency/);
  });
  it("rounds basis points half up", () => {
    expect(applyBasisPoints(money(12500, "GHS"), 350).amountMinor).toBe(438n);
  });
  it("formats minor units", () => {
    expect(formatMoney(money(12938, "GHS"))).toBe("GHS 129.38");
  });
});
