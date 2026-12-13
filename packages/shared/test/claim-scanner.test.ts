import { describe, expect, it } from "vitest";
import { scanSection } from "../src/claims/claim-scanner";

const facts = { businessName: "Ama's Kitchen", phoneNumbers: ["024 555 0123"], prices: [], testimonials: [], addresses: [] };

describe("claim scanner", () => {
  it("flags an invented price", () => {
    const c = scanSection({ heading: "Braids from GHS 150" }, facts);
    expect(c).toEqual([{ type: "price", text: "GHS 150", path: "heading" }]);
  });
  it("flags invented opening hours", () => {
    const c = scanSection({ body: "Open Mon–Sat, 9am–7pm" }, facts);
    expect(c.some((x) => x.type === "hours")).toBe(true);
  });
  it("flags a made-up testimonial", () => {
    const c = scanSection({ body: "“Best stylist in Accra, every time!” – Ama K." }, facts);
    expect(c.some((x) => x.type === "testimonial")).toBe(true);
  });
  it("allows a phone number from the brief", () => {
    expect(scanSection({ body: "Call 024 555 0123" }, facts)).toEqual([]);
  });
});
