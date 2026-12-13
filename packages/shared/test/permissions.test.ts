import { describe, expect, it } from "vitest";
import { can } from "../src/permissions";

describe("permissions", () => {
  it("editors cannot publish by default", () => {
    expect(can([{ role: "editor", financeAccess: false }], "site.publish")).toBe(false);
  });
  it("reviewers are read-only", () => {
    expect(can([{ role: "reviewer", financeAccess: false }], "project.edit")).toBe(false);
    expect(can([{ role: "reviewer", financeAccess: false }], "preview.view")).toBe(true);
  });
  it("finance export needs an explicit grant", () => {
    expect(can([{ role: "merchant_operator", financeAccess: false }], "finance.export")).toBe(false);
    expect(can([{ role: "merchant_operator", financeAccess: true }], "finance.export")).toBe(true);
  });
});
