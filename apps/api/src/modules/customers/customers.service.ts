import { Injectable } from "@nestjs/common";
import { withTenant } from "@krepton/db";
import { audit } from "@krepton/domain";
import { Blocked, NotFound } from "@krepton/shared";
import { QueueService } from "../../common/queue.service";
import type { RequestContext } from "../../common/request-context";
import type { MessageCustomerInput, UpdateCustomerInput } from "./customers.schema";
import { normalisePhone } from "./upsert-customer";

const toJson = (o: unknown) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
const DAY = 86_400_000;

export type CustomerType = "regular" | "new" | "wholesale" | "lead" | "customer";

export function customerType(tags: string[], paidCount: number, createdAt: Date, now = Date.now()): CustomerType {
  if (tags.some((t) => t.toLowerCase() === "wholesale")) return "wholesale";
  if (paidCount >= 3) return "regular";
  if (paidCount >= 1 && now - createdAt.getTime() <= 30 * DAY) return "new";
  if (paidCount === 0) return "lead";
  return "customer";
}

@Injectable()
export class CustomersService {
  constructor(private readonly queues: QueueService) {}

  list(ctx: RequestContext, projectId: string, query?: string) {
    return withTenant(ctx, async (tx) => {
      const q = query?.trim();
      const where: Record<string, unknown> = { projectId };
      if (q) {
        const digits = q.replace(/\D/g, "");
        where.OR = [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          ...(digits ? [{ phone: { contains: digits } }] : []), // a text-only search must not touch the phone column
          { city: { contains: q, mode: "insensitive" } },
        ];
      }
      const customers = await tx.customer.findMany({ where, orderBy: { createdAt: "desc" }, take: 500 });
      const orders = await tx.order.findMany({
        where: { projectId, paymentState: "paid", customerId: { in: customers.map((c) => c.id) } },
        orderBy: { createdAt: "desc" },
        include: { items: true },
      });
      return toJson(customers.map((c) => {
        const mine = orders.filter((o) => o.customerId === c.id);
        const spent = mine.reduce((s, o) => s + o.totalMinor, 0n);
        const counts = new Map<string, number>();
        for (const o of mine) for (const i of o.items) counts.set(i.nameSnapshot, (counts.get(i.nameSnapshot) ?? 0) + i.quantity);
        const favouriteProduct = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
        return {
          id: c.id, name: c.name, email: c.email, phone: c.phone, city: c.city, tags: c.tags, notes: c.notes,
          type: customerType(c.tags, mine.length, c.createdAt),
          orderCount: mine.length, spentMinor: spent, avgOrderMinor: mine.length ? spent / BigInt(mine.length) : 0n,
          lastOrderAt: mine[0]?.createdAt ?? null, favouriteProduct, createdAt: c.createdAt,
        };
      }));
    });
  }

  get(ctx: RequestContext, projectId: string, customerId: string) {
    return withTenant(ctx, async (tx) => {
      const c = await tx.customer.findFirst({ where: { id: customerId, projectId } });
      if (!c) throw new NotFound("That customer");
      const [orders, enquiries] = await Promise.all([
        tx.order.findMany({ where: { projectId, customerId }, orderBy: { createdAt: "desc" }, take: 100 }),
        tx.enquiry.findMany({ where: { projectId, customerId }, orderBy: { createdAt: "desc" }, take: 100 }),
      ]);
      const paid = orders.filter((o) => o.paymentState === "paid");
      const spent = paid.reduce((s, o) => s + o.totalMinor, 0n);
      return toJson({
        id: c.id, name: c.name, email: c.email, phone: c.phone, city: c.city, tags: c.tags, notes: c.notes, createdAt: c.createdAt,
        type: customerType(c.tags, paid.length, c.createdAt),
        orderCount: paid.length, spentMinor: spent, avgOrderMinor: paid.length ? spent / BigInt(paid.length) : 0n,
        lastOrderAt: paid[0]?.createdAt ?? null,
        orders: orders.map((o) => ({ id: o.id, reference: o.reference, totalMinor: o.totalMinor, createdAt: o.createdAt, fulfilmentState: o.fulfilmentState })),
        enquiries,
      });
    });
  }

  update(ctx: RequestContext, projectId: string, customerId: string, input: UpdateCustomerInput) {
    return withTenant(ctx, async (tx) => {
      const c = await tx.customer.findFirst({ where: { id: customerId, projectId } });
      if (!c) throw new NotFound("That customer");
      const data: Record<string, unknown> = {};
      if (input.notes !== undefined) data.notes = input.notes;
      if (input.tags !== undefined) data.tags = [...new Set(input.tags)];
      if (input.name !== undefined) data.name = input.name;
      if (input.city !== undefined) data.city = input.city;
      const updated = await tx.customer.update({ where: { id: customerId }, data });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "customer.update", targetType: "customer", targetId: customerId });
      return toJson(updated);
    });
  }

  /** Messages a customer by email (queued for the worker) or WhatsApp (returns a link to open). */
  async message(ctx: RequestContext, projectId: string, customerId: string, input: MessageCustomerInput) {
    const c = await withTenant(ctx, async (tx) => {
      const found = await tx.customer.findFirst({ where: { id: customerId, projectId }, include: { project: true } });
      if (!found) throw new NotFound("That customer");
      return found;
    });
    if (input.channel === "whatsapp") {
      const digits = c.phone ? normalisePhone(c.phone) : null;
      if (!digits) throw new Blocked("We have no phone number for this customer. Send an email instead.");
      await withTenant(ctx, (tx) => audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "customer.message_whatsapp", targetType: "customer", targetId: customerId, detail: {} }));
      return { whatsappUrl: `https://wa.me/${digits}?text=${encodeURIComponent(input.body)}` };
    }
    if (!c.email) throw new Blocked("We have no email address for this customer. Use WhatsApp instead.");
    await this.queues.add("notify", "notify.email", { to: c.email, subject: `A message from ${c.project.name}`, text: input.body });
    await withTenant(ctx, (tx) => audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "customer.message_email", targetType: "customer", targetId: customerId, detail: {} }));
    return { sent: true };
  }
}
