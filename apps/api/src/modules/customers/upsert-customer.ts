import type { Tx } from "@krepton/db";

/** Phone is the identity: digits only with country code. Ghana: a leading 0 becomes 233. */
export function normalisePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "233" + d.slice(1);
  else if (d.length === 9) d = "233" + d; // local number typed without the leading 0
  return d.length >= 9 ? d : null;
}

export interface UpsertCustomerInput {
  workspaceId: string;
  projectId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
}

/**
 * Finds the customer by normalised phone, then by lowercase email; creates one if none.
 * Fills in empty fields on an existing customer but never overwrites what is there.
 * Works inside withTenant or systemDb.$transaction.
 */
export async function upsertCustomer(tx: Tx, input: UpsertCustomerInput) {
  const phone = normalisePhone(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  const name = input.name.trim() || "Customer";
  const city = input.city?.trim() || null;

  let found = phone ? await tx.customer.findFirst({ where: { projectId: input.projectId, phone } }) : null;
  if (!found && email) found = await tx.customer.findFirst({ where: { projectId: input.projectId, email: { equals: email, mode: "insensitive" } } });

  if (!found) {
    return tx.customer.create({ data: { workspaceId: input.workspaceId, projectId: input.projectId, name, phone, email, city } });
  }
  const data: { name?: string; phone?: string; email?: string; city?: string } = {};
  if (!found.name && name) data.name = name;
  if (!found.phone && phone) data.phone = phone;
  if (!found.email && email) data.email = email;
  if (!found.city && city) data.city = city;
  return Object.keys(data).length ? tx.customer.update({ where: { id: found.id }, data }) : found;
}
