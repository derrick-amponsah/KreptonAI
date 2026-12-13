import { describe, expect, it } from "vitest";
import { nextCheckAt } from "../src/payments/attempt-schedule";
import { nextOutboxAttempt } from "../src/outbox/outbox";

describe("reconciliation schedule", () => {
  const t0 = new Date("2026-12-23T10:00:00Z");
  it("checks at 1, 5, 15 and 60 minutes, then hourly", () => {
    const mins = [0, 1, 2, 3, 4, 5].map((n) => (nextCheckAt(n, t0)!.getTime() - t0.getTime()) / 60000);
    expect(mins).toEqual([1, 5, 15, 60, 120, 180]);
  });
  it("stops after 48 hours", () => {
    expect(nextCheckAt(60, t0)).toBeNull();
  });
});

describe("outbox back-off", () => {
  it("doubles and caps at 10 minutes", () => {
    const now = new Date(0);
    expect(nextOutboxAttempt(0, now).getTime()).toBe(5000);
    expect(nextOutboxAttempt(20, now).getTime()).toBe(600000);
  });
});
