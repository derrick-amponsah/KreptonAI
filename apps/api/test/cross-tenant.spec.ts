import { describe, expect, it } from "vitest";
import { systemDb, withTenant } from "@krepton/db";
import { twoTenants } from "./helpers/fixtures";

// SEC-01 / SEC-03: every resource type of client B must be invisible to client A.
describe("row-level security across clients", () => {
  it("hides another workspace's projects, pages, enquiries, orders and assets", async () => {
    const { a, b } = await twoTenants();
    const page = await systemDb.page.create({ data: { workspaceId: b.workspaceId, projectId: b.projectId, slug: "home", title: "Home" } });
    await systemDb.asset.create({ data: { workspaceId: b.workspaceId, projectId: b.projectId, storageKey: "k", mimeType: "image/png", bytes: 1 } });

    const seen = await withTenant(a, async (tx) => ({
      project: await tx.project.findUnique({ where: { id: b.projectId } }),
      page: await tx.page.findUnique({ where: { id: page.id } }),
      assets: await tx.asset.count({ where: { projectId: b.projectId } }),
      orders: await tx.order.count({ where: { projectId: b.projectId } }),
      enquiries: await tx.enquiry.count({ where: { projectId: b.projectId } }),
    }));
    expect(seen).toEqual({ project: null, page: null, assets: 0, orders: 0, enquiries: 0 });
  });

  it("can't fake another workspace id without membership", async () => {
    const { a, b } = await twoTenants();
    const rows = await withTenant({ userId: a.userId, workspaceId: b.workspaceId }, (tx) => tx.project.findMany());
    expect(rows).toEqual([]); // not an owner there and no project grants
  });

  it("an editor assigned to one project can't see the other project in the same workspace", async () => {
    const { a } = await twoTenants();
    const editor = await systemDb.user.create({ data: { email: `ed-${Date.now()}@test.dev`, firstName: "Editor", lastName: "Test", passwordHash: "x:y" } });
    await systemDb.workspaceMember.create({ data: { workspaceId: a.workspaceId, userId: editor.id } });
    const other = await systemDb.project.create({ data: { workspaceId: a.workspaceId, ownerUserId: a.userId, name: "Other", type: "landing" } });
    await systemDb.projectRoleGrant.create({ data: { workspaceId: a.workspaceId, projectId: a.projectId, userId: editor.id, role: "editor", grantedBy: a.userId } });
    const visible = await withTenant({ userId: editor.id, workspaceId: a.workspaceId }, (tx) => tx.project.findMany({ select: { id: true } }));
    expect(visible.map((p) => p.id)).toEqual([a.projectId]);
    expect(visible.map((p) => p.id)).not.toContain(other.id);
  });
});
