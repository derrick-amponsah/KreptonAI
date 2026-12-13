import { systemDb as db } from "../src/system";
import { scryptSync, randomBytes } from "node:crypto";

// Demo data matching the UI designs: Ama's Kitchen, an owner and an agency editor.
function hash(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

async function main() {
  const owner = await db.user.upsert({
    where: { email: "ama@example.com" },
    update: {},
    create: {
      email: "ama@example.com", firstName: "Ama", lastName: "Mensah", phoneCountryCode: "+233", phoneNumber: "245550123",
      passwordHash: hash("demo-password-1"), emailVerifiedAt: new Date(),
      identities: { create: { provider: "password", providerUserId: "ama@example.com", emailAtProvider: "ama@example.com" } },
      termsAcceptances: { create: [{ document: "terms", version: "2026-12-08" }, { document: "privacy", version: "2026-12-08" }] },
    },
  });
  const ws = await db.workspace.create({ data: { name: "Ama’s Kitchen", ownerUserId: owner.id } });
  await db.workspaceMember.create({ data: { workspaceId: ws.id, userId: owner.id, role: "owner" } });
  const project = await db.project.create({
    data: { workspaceId: ws.id, ownerUserId: owner.id, type: "store", name: "Ama’s Kitchen" },
  });
  await db.projectRoleGrant.create({
    data: { workspaceId: ws.id, projectId: project.id, userId: owner.id, role: "owner", grantedBy: owner.id },
  });
  await db.storeSettings.create({
    data: { workspaceId: ws.id, projectId: project.id, currency: "GHS", deliveryChargeMinor: 2000n },
  });
  console.log({ workspaceId: ws.id, projectId: project.id, login: "ama@example.com / demo-password-1" });
}
main().finally(() => db.$disconnect());
