import { describe, expect, it } from "vitest";
import { renderPage } from "../src/render/render-page";

describe("renderPage", () => {
  it("escapes text and links the WhatsApp button", () => {
    const html = renderPage("Ama's <Kitchen>", { slug: "home", title: "Home", sections: [{ kind: "hero", contentJson: { heading: "Hi <script>", cta: { label: "Order on WhatsApp", action: "whatsapp" } } }] }, [{ slug: "home", title: "Home" }], { whatsappUrl: "https://wa.me/233245550123", hasEnquiryForm: false });
    expect(html).toContain("Hi &lt;script&gt;");
    expect(html).toContain('href="https://wa.me/233245550123"');
    expect(html).not.toContain("<script>");
  });
});
