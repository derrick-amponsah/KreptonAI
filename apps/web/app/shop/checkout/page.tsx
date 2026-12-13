import { Checkout } from "./Checkout";

export const metadata = { title: "Checkout" };

/** Figma screen 10 "Checkout (phone)". The shop is named by ?site=<hosted subdomain>. */
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { site } = await searchParams;
  return <Checkout site={(site ?? "").toLowerCase()} />;
}
