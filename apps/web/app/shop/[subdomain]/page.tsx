import { Storefront } from "./Storefront";

export const metadata = { title: "Order online" };

/** Figma screen 9 "Live site (phone)": the public storefront for a live site, by hosted subdomain. */
export default async function StorefrontPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  return <Storefront site={subdomain.toLowerCase()} />;
}
