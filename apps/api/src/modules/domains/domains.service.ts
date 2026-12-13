import { Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { withTenant } from "@krepton/db";
import { Blocked, Conflict } from "@krepton/shared";
import { QueueService } from "../../common/queue.service";
import type { RequestContext } from "../../common/request-context";
import { env } from "../../config/env";

type Rec = { type: "TXT" | "CNAME"; name: string; value: string };

/** DNS records the owner must add: the ownership TXT, plus a CNAME for www hostnames. */
function dnsRecords(hostname: string, token: string, subdomain?: string): Rec[] {
  const recs: Rec[] = [{ type: "TXT", name: `_krepton-verify.${hostname}`, value: token }];
  if (hostname.startsWith("www.") && subdomain) recs.push({ type: "CNAME", name: "www", value: `${subdomain}.${env.HOSTED_DOMAIN}` });
  return recs;
}

const uiState = (s: string): "pending" | "active" | "failed" => (s === "active" ? "active" : s === "failed" ? "failed" : "pending");

const HOST = /^(?=.{4,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/;

@Injectable()
export class DomainsService {
  constructor(private readonly queues: QueueService) {}

  /** Starts custom-domain connection with a DNS TXT record to prove ownership (KRE-PUB-02, DOM-01). */
  connect(ctx: RequestContext, projectId: string, hostname: string) {
    const host = hostname.trim().toLowerCase();
    if (!HOST.test(host)) throw new Blocked("Enter a domain like www.example.com.");
    return withTenant(ctx, async (tx) => {
      const token = `krepton-verify=${randomBytes(12).toString("hex")}`;
      try {
        const d = await tx.domain.create({ data: { workspaceId: ctx.workspaceId, projectId, hostname: host, verificationToken: token } });
        await this.queues.add("domains", "verify", { domainId: d.id }, `verify:${d.id}`);
        return { domain: d, instructions: { type: "TXT", name: `_krepton-verify.${host}`, value: token }, dnsRecords: dnsRecords(host, token, (await tx.siteAddress.findUnique({ where: { projectId } }))?.subdomain), note: "Your hosted address keeps working while you set this up." };
      } catch {
        throw new Conflict("That domain is already connected to a site.");
      }
    });
  }

  list(ctx: RequestContext, projectId: string) {
    return withTenant(ctx, async (tx) => {
      const [domains, addr] = await Promise.all([tx.domain.findMany({ where: { projectId } }), tx.siteAddress.findUnique({ where: { projectId } })]);
      return domains.map((d) => ({ ...d, state: uiState(d.state), dnsRecords: dnsRecords(d.hostname, d.verificationToken, addr?.subdomain) }));
    });
  }

  async recheck(ctx: RequestContext, domainId: string) {
    await this.queues.add("domains", "verify", { domainId }, `verify:${domainId}:${Date.now()}`);
    return { status: "checking" };
  }
}
