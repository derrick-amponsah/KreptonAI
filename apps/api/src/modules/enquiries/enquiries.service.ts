import { Injectable } from "@nestjs/common";
import { Prisma, systemDb, withTenant } from "@krepton/db";
import { enqueueOutbox } from "@krepton/domain";
import { audit } from "@krepton/domain";
import { Blocked, NotFound } from "@krepton/shared";
import { findPublicSite } from "../../common/public-site";
import { QueueService } from "../../common/queue.service";
import type { RequestContext } from "../../common/request-context";
import { normalisePhone, upsertCustomer } from "../customers/upsert-customer";
import type { EnquiryInput, ReplyInput } from "./enquiry.schema";

@Injectable()
export class EnquiriesService {
  constructor(private readonly queues: QueueService) {}

  /**
   * Stores a visitor's enquiry and queues the email alert in one transaction (KRE-ENQ-01).
   * The caller shows "Received" only after this resolves, so there's never a false confirmation.
   */
  async submit(host: string, input: EnquiryInput) {
    const addr = await findPublicSite(host);
    const form = await systemDb.enquiryForm.findFirst({ where: { projectId: addr.projectId, enabled: true } });
    if (!form) throw new Blocked("This site isn't taking enquiries right now.");
    // Spam protection beyond the honeypot: cap how fast one site can receive enquiries, and ignore an identical repeat.
    const since = new Date(Date.now() - 10 * 60_000);
    const recent = await systemDb.enquiry.findMany({ where: { projectId: addr.projectId, createdAt: { gte: since } }, select: { payloadJson: true }, take: 100 });
    if (recent.some((r) => { const q = r.payloadJson as { contact?: string; message?: string }; return q.contact === input.contact && q.message === input.message; })) return { received: true };
    if (recent.length >= 30) throw new Blocked("This site is getting a lot of enquiries right now. Please try again in a few minutes, or use WhatsApp.");
    try {
      return await systemDb.$transaction(async (tx) => {
        const isEmail = input.contact.includes("@");
        const customer = await upsertCustomer(tx, {
          workspaceId: addr.workspaceId, projectId: addr.projectId, name: input.name,
          ...(isEmail ? { email: input.contact } : { phone: input.contact }),
        });
        const e = await tx.enquiry.create({
          data: {
            workspaceId: addr.workspaceId, projectId: addr.projectId, formId: form.id, dedupeKey: input.dedupeKey,
            payloadJson: { name: input.name, contact: input.contact, message: input.message },
            subject: input.message.slice(0, 60), lastActivityAt: new Date(), customerId: customer.id,
          },
        });
        await tx.enquiryMessage.create({
          data: { workspaceId: addr.workspaceId, projectId: addr.projectId, enquiryId: e.id, direction: "inbound", channel: "form", body: input.message, deliveryState: "sent" },
        });
        await enqueueOutbox(tx, { workspaceId: addr.workspaceId, aggregateType: "enquiry", aggregateId: e.id, eventType: "notify.enquiry", payload: { enquiryId: e.id } });
        return { received: true };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { received: true }; // replayed from the edge buffer
      throw err;
    }
  }

  inbox(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, (tx) => tx.enquiry.findMany({ where: { projectId }, orderBy: { lastActivityAt: "desc" }, take: 200 }));
  }

  /** One enquiry with its conversation, oldest message first. */
  thread(ctx: RequestContext, projectId: string, enquiryId: string) {
    return withTenant(ctx, async (tx) => {
      const e = await tx.enquiry.findFirst({ where: { id: enquiryId, projectId }, include: { messages: { orderBy: { createdAt: "asc" } } } });
      if (!e) throw new NotFound("That enquiry");
      return e;
    });
  }

  /** Replies by email (sent by the worker), WhatsApp (returns a link to open) or a private note. */
  async reply(ctx: RequestContext, projectId: string, enquiryId: string, input: ReplyInput) {
    const info = await withTenant(ctx, async (tx) => {
      const e = await tx.enquiry.findFirst({ where: { id: enquiryId, projectId }, include: { form: true, project: true } });
      if (!e) throw new NotFound("That enquiry");
      return e;
    });
    const p = info.payloadJson as { contact?: string };
    const contact = (p.contact ?? "").trim();
    let to = "";
    let waUrl: string | undefined;
    if (input.channel === "email") {
      if (!contact.includes("@")) throw new Blocked("This visitor left a phone number, not an email. Reply on WhatsApp instead.");
      to = contact;
    } else if (input.channel === "whatsapp") {
      const digits = contact.includes("@") ? null : normalisePhone(contact);
      if (!digits) throw new Blocked("This visitor left an email, not a phone number. Reply by email instead.");
      waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(input.body)}`;
    }
    const outbound = input.channel !== "note";
    const message = await withTenant(ctx, async (tx) => {
      const m = await tx.enquiryMessage.create({
        data: {
          workspaceId: ctx.workspaceId, projectId, enquiryId, direction: outbound ? "outbound" : "note", channel: input.channel,
          body: input.body, authorUserId: ctx.userId, deliveryState: input.channel === "email" ? "queued" : "sent",
        },
      });
      await tx.enquiry.update({ where: { id: enquiryId }, data: { lastActivityAt: new Date(), ...(outbound ? { status: "replied" } : {}) } });
      await audit(tx, { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: `enquiry.reply_${input.channel}`, targetType: "enquiry", targetId: enquiryId, detail: { messageId: m.id } });
      return m;
    });
    if (input.channel === "email") {
      try {
        await this.queues.add("notify", "notify.email", {
          to, subject: `Reply from ${info.project.name}`, text: input.body,
          ...(info.form.recipientEmail ? { replyTo: info.form.recipientEmail } : {}),
        });
      } catch (err) {
        await withTenant(ctx, (tx) => tx.enquiryMessage.update({ where: { id: message.id }, data: { deliveryState: "failed" } }));
        throw err;
      }
      // The job has no delivery callback, so "sent" means handed to the mail queue.
      return withTenant(ctx, (tx) => tx.enquiryMessage.update({ where: { id: message.id }, data: { deliveryState: "sent" } }));
    }
    return waUrl ? { message, whatsappUrl: waUrl } : message;
  }

  markRead(ctx: RequestContext, enquiryId: string) {
    return withTenant(ctx, (tx) => tx.enquiry.update({ where: { id: enquiryId }, data: { status: "read" } }));
  }
}
