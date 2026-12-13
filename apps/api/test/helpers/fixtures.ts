import { systemDb } from "@krepton/db";
import { randomUUID } from "node:crypto";

/** Creates two separate client workspaces with one project each (agency scenario J04). */
export async function twoTenants() {
  const make = async (label: string) => {
    const user = await systemDb.user.create({ data: { email: `${label}-${randomUUID()}@test.dev`, firstName: label, lastName: "Test", passwordHash: "x:y" } });
    const ws = await systemDb.workspace.create({ data: { name: label, ownerUserId: user.id } });
    await systemDb.workspaceMember.create({ data: { workspaceId: ws.id, userId: user.id, role: "owner" } });
    const project = await systemDb.project.create({ data: { workspaceId: ws.id, ownerUserId: user.id, name: label, type: "store" } });
    await systemDb.projectRoleGrant.create({ data: { workspaceId: ws.id, projectId: project.id, userId: user.id, role: "owner", grantedBy: user.id } });
    return { userId: user.id, workspaceId: ws.id, projectId: project.id };
  };
  return { a: await make("client-a"), b: await make("client-b") };
}

/** A pending order with one attempt, for payment tests. */
export async function pendingOrder(t: { workspaceId: string; projectId: string }, totalMinor = 12938n) {
  const order = await systemDb.order.create({
    data: {
      workspaceId: t.workspaceId, projectId: t.projectId, reference: `KR-${randomUUID().slice(0, 6).toUpperCase()}`, checkoutId: randomUUID(),
      currency: "GHS", subtotalMinor: totalMinor, deliveryMinor: 0n, taxMinor: 0n, totalMinor, totalsJson: {}, shopperJson: { name: "Kwame" },
    },
  });
  const attempt = await systemDb.paymentAttempt.create({
    data: { workspaceId: t.workspaceId, orderId: order.id, attemptNo: 1, idempotencyKey: randomUUID(), providerReference: `${order.reference}-1`, expiresAt: new Date(Date.now() + 600000), state: "pending" },
  });
  return { order, attempt };
}
