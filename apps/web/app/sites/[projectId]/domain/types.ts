export type DnsRecord = { type: string; name: string; value: string };
export type DomainRow = {
  id: string;
  hostname: string;
  verificationToken: string;
  state: "pending" | "verified" | "active" | "failed";
  certStatus?: string | null;
  verifiedAt?: string | null;
  dnsRecords?: DnsRecord[]; // CONTRACT: domains.dns
};

/** DNS records to show: from the contract when present, else the TXT record built from the verification token. */
export function recordsFor(d: Pick<DomainRow, "hostname" | "verificationToken" | "dnsRecords">): DnsRecord[] {
  if (d.dnsRecords?.length) return d.dnsRecords;
  return [{ type: "TXT", name: `_krepton.${d.hostname}`, value: d.verificationToken }];
}

export const DOMAIN_BADGE: Record<DomainRow["state"], { tone: "warning" | "info" | "success" | "critical"; label: string }> = {
  pending: { tone: "warning", label: "Pending" },
  verified: { tone: "info", label: "Pending" },
  active: { tone: "success", label: "Connected" },
  failed: { tone: "critical", label: "Failed" },
};
