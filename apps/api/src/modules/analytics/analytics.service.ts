import { Injectable } from "@nestjs/common";
import { systemDb, withTenant } from "@krepton/db";
import { findPublicSite } from "../../common/public-site";
import type { RequestContext } from "../../common/request-context";
import { EventSchema, sourceOf } from "./analytics.schema";

const DAY = 86_400_000;
const day = (d: Date) => d.toISOString().slice(0, 10);
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

@Injectable()
export class AnalyticsService {
  /** Stores one anonymous visit event. Anything invalid or unknown is dropped silently. */
  async record(raw: unknown) {
    try {
      const r = EventSchema.safeParse(raw);
      if (!r.success) return;
      const e = r.data;
      const addr = await findPublicSite(e.site);
      await systemDb.siteEvent.create({
        data: {
          workspaceId: addr.workspaceId, projectId: addr.projectId, kind: e.kind, visitorKey: e.visitorKey,
          source: sourceOf(e.referrer), path: e.path ?? null, productId: e.productId ?? null,
        },
      });
    } catch { /* never surface errors to the beacon */ }
  }

  summary(ctx: RequestContext, projectId: string, rangeIn: number) {
    const range = [7, 30, 90].includes(rangeIn) ? rangeIn : 30;
    const now = new Date();
    const from = new Date(startOfDay(now).getTime() - (range - 1) * DAY);
    const prevFrom = new Date(from.getTime() - range * DAY);
    return withTenant(ctx, async (tx) => {
      const orders = await tx.order.findMany({
        where: { projectId, paymentState: "paid", createdAt: { gte: prevFrom } },
        select: { createdAt: true, totalMinor: true },
      });
      const cur = orders.filter((o) => o.createdAt >= from);
      const prev = orders.filter((o) => o.createdAt < from);
      const sum = (l: typeof orders) => l.reduce((s, o) => s + o.totalMinor, 0n);
      const revenue = sum(cur), revenuePrev = sum(prev);

      const buckets = new Map<string, { revenue: bigint; orders: number }>();
      for (let i = 0; i < range; i++) buckets.set(day(new Date(from.getTime() + i * DAY)), { revenue: 0n, orders: 0 });
      for (const o of cur) {
        const b = buckets.get(day(o.createdAt));
        if (b) { b.revenue += o.totalMinor; b.orders++; }
      }

      const groups = await tx.siteEvent.groupBy({ by: ["visitorKey", "kind", "source"], where: { projectId, createdAt: { gte: from } } });
      const prevViews = await tx.siteEvent.groupBy({ by: ["visitorKey"], where: { projectId, kind: "page_view", createdAt: { gte: prevFrom, lt: from } } });
      const anyEver = await tx.siteEvent.findFirst({ where: { projectId }, select: { id: true } });

      const visitors = new Set(groups.map((g) => g.visitorKey));
      const of = (k: string) => new Set(groups.filter((g) => g.kind === k).map((g) => g.visitorKey)).size;
      const views = of("page_view");
      const pct = (n: number, d: number) => Math.min(100, Math.round((n / d) * 1000) / 10);

      let sources: { source: string; share: number; orders: number }[] | null = null;
      if (visitors.size > 0) {
        const bySource = new Map<string, Set<string>>();
        const seen = new Set<string>();
        for (const g of groups) {
          if (seen.has(g.visitorKey)) continue;
          seen.add(g.visitorKey);
          (bySource.get(g.source) ?? bySource.set(g.source, new Set()).get(g.source)!).add(g.visitorKey);
        }
        sources = [...bySource].map(([source, s]) => ({ source, share: Math.round((s.size / visitors.size) * 1000) / 10, orders: 0 })).sort((a, b) => b.share - a.share);
      }

      return {
        range, from: from.toISOString(), to: now.toISOString(),
        revenueMinor: revenue.toString(), revenuePrevMinor: revenuePrev.toString(),
        orders: cur.length, ordersPrev: prev.length,
        conversionPct: views > 0 ? pct(cur.length, views) : null,
        conversionPrevPct: prevViews.length > 0 ? pct(prev.length, prevViews.length) : null,
        avgOrderMinor: (cur.length ? revenue / BigInt(cur.length) : 0n).toString(),
        avgOrderPrevMinor: (prev.length ? revenuePrev / BigInt(prev.length) : 0n).toString(),
        daily: [...buckets].map(([date, b]) => ({ date, revenueMinor: b.revenue.toString(), orders: b.orders })),
        funnel: visitors.size > 0
          ? { visited: visitors.size, viewedProduct: of("product_view"), addedToCart: of("add_to_cart"), startedCheckout: of("checkout_start"), ordered: cur.length }
          : null,
        sources,
        tracking: !!anyEver,
      };
    });
  }
}
