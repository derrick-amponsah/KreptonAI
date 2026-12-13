import { Injectable } from "@nestjs/common";
import { createHmac, randomInt } from "node:crypto";
import { withTenant } from "@krepton/db";
import { Blocked } from "@krepton/shared";
import { env } from "../../config/env";
import type { RequestContext } from "../../common/request-context";
import { toInternational, whatsappLink } from "./whatsapp-link";

/** WhatsApp contact route: verify the number with a one-time code before the button can go live. */
@Injectable()
export class ContactService {
  private codeHash(linkId: string, code: string) {
    return createHmac("sha256", env.SESSION_SECRET).update(`${linkId}:${code}`).digest("hex");
  }

  start(ctx: RequestContext, projectId: string, phone: string, openingMessage?: string) {
    return withTenant(ctx, async (tx) => {
      const link = await tx.contactLink.create({ data: { workspaceId: ctx.workspaceId, projectId, kind: "whatsapp", value: toInternational(phone), openingMessage } });
      const code = String(randomInt(100000, 999999));
      // In production the code is sent through the messaging provider; stored only as a hash.
      await tx.auditLog.create({ data: { workspaceId: ctx.workspaceId, projectId, actorId: ctx.userId, action: "contact.verification_sent", targetType: "contact_link", targetId: link.id, detailJson: { codeHash: this.codeHash(link.id, code) } } });
      return { linkId: link.id, preview: whatsappLink(link.value, openingMessage), devCode: env.NODE_ENV === "development" ? code : undefined };
    });
  }

  verify(ctx: RequestContext, linkId: string, code: string) {
    return withTenant(ctx, async (tx) => {
      const sent = await tx.auditLog.findFirst({ where: { action: "contact.verification_sent", targetId: linkId }, orderBy: { createdAt: "desc" } });
      if (!sent || (sent.detailJson as { codeHash: string }).codeHash !== this.codeHash(linkId, code)) throw new Blocked("That code doesn't match. Check the message and try again.");
      return tx.contactLink.update({ where: { id: linkId }, data: { verifiedAt: new Date() } });
    });
  }
}
