import { OrderStatus } from "./OrderStatus";

export const metadata = { title: "Your order" };

/** Figma screens 11 "Payment pending" and 12 "Payment confirmed" (PAY-05). */
export default async function OrderStatusPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ site?: string }> }) {
  const [{ orderId }, { site }] = await Promise.all([params, searchParams]);
  return <OrderStatus orderId={orderId} siteHint={site?.toLowerCase() ?? null} />;
}
