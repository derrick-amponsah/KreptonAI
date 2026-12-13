import { describe, expect, it } from "vitest";
import { renderPage } from "../src/render/render-page";

describe("renderPage", () => {
  it("escapes text and links the WhatsApp button", () => {
    const html = renderPage("Ama's <Kitchen>", { slug: "home", title: "Home", sections: [{ kind: "hero", contentJson: { heading: "Hi <script>", cta: { label: "Order on WhatsApp", action: "whatsapp" } } }] }, [{ slug: "home", title: "Home" }], { whatsappUrl: "https://wa.me/233245550123", hasEnquiryForm: false });
    expect(html).toContain("Hi &lt;script&gt;");
    expect(html).toContain('href="https://wa.me/233245550123"');
    expect(html).not.toContain("<script>");
  });

  const page = (content: object) => ({ slug: "home", title: "Home", sections: [{ kind: "hero", contentJson: content }] });
  const render = (content: object, assetUrls?: Record<string, string>) =>
    renderPage("Shop", page(content), [{ slug: "home", title: "Home" }], { hasEnquiryForm: false, assetUrls });

  it("renders hero layout and background classes", () => {
    const html = render({ heading: "Hi", layout: "centred", background: "plum" });
    expect(html).toContain('class="s-hero l-centered bg-plum"');
    expect(html).toContain("#3B2342");
    expect(html).toContain("#FBF6EC");
    expect(html).toContain("#EFE4D0");
  });

  it("renders the image with its alt text, escaped", () => {
    const html = render({ heading: "Hi", layout: "split", imageAssetId: "a1", imageAlt: 'Ama "baking"' }, { a1: "/assets/a1.jpg" });
    expect(html).toContain('<img class="s-img" src="/assets/a1.jpg" alt="Ama &quot;baking&quot;"');
  });

  it("uses empty alt for decorative images and puts the photo behind the text", () => {
    const html = render({ heading: "Hi", layout: "photo", imageAssetId: "a1", imageAlt: "ignored", imageDecorative: true }, { a1: "/assets/a1.png" });
    expect(html).toContain('alt=""');
    expect(html.indexOf("<img")).toBeLessThan(html.indexOf('<div class="s-text">'));
  });

  it("leaves sections without the new fields unchanged", () => {
    expect(render({ heading: "Hi" })).toContain('<section class="s-hero"><h1>Hi</h1></section>');
  });
});
