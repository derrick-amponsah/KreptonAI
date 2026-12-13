import { Injectable } from "@nestjs/common";
import { Prisma, systemDb, withTenant } from "@krepton/db";
import { enqueueOutbox } from "@krepton/domain";
import { Blocked } from "@krepton/shared";
import { findPublicSite } from "../../common/public-site";
import type { RequestContext } from "../../common/request-context";
import type { EnquiryInput } from "./enquiry.schema";

@Injectable()
export class EnquiriesService {
  /**
   * Stores a visitor's enquiry and queues the email alert in one transaction (KRE-ENQ-01).
   * The caller shows "Received" only after this resolves, so there's never a false confirmation.
   */
  async submit(host: string, input: EnquiryInput) {
    const addr = await findPublicSite(host);
    const form = await systemDb.enquiryForm.findFirst({ where: { projectId: addr.projectId, enabled: true } });
    if (!form) throw new Blocked("This site isn't taking enquiries right now.");
    try {
      return await systemDb.$transaction(async (tx) => {
        const e = await tx.enquiry.create({
          data: { workspaceId: addr.workspaceId, projectId: addr.projectId, formId: form.id, dedupeKey: input.dedupeKey, payloadJson: { name: input.name, contact: input.contact, message: input.message } },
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
    return withTenant(ctx, (tx) => tx.enquiry.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 200 }));
  }

  markRead(ctx: RequestContext, enquiryId: string) {
    return withTenant(ctx, (tx) => tx.enquiry.update({ where: { id: enquiryId }, data: { status: "read" } }));
  }
}
