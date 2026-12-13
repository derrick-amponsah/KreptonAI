import { describe, expect, it } from "vitest";
import { systemDb } from "@krepton/db";
import { cancelTarget, confirmServedRelease, markPropagationFailed, setTargetRelease } from "@krepton/domain";
import { twoTenants } from "./helpers/fixtures";

// Design review 9.1 / FAIL-01: database updated, edge update fails -> last working version stays live.
describe("release pointers", () => {
  it("keeps the served release until the edge confirms the new one", async () => {
    const { a } = await twoTenants();
    await systemDb.siteAddress.create({ data: { workspaceId: a.workspaceId, projectId: a.projectId, subdomain: `t${Date.now()}` } });
    const mk = (v: number) => systemDb.release.create({ data: { workspaceId: a.workspaceId, projectId: a.projectId, version: v, snapshotKey: `r/${v}/`, releasedBy: a.userId } });
    const v7 = await mk(7);
    const v8 = await mk(8);

    await systemDb.$transaction((tx) => setTargetRelease(tx, { workspaceId: a.workspaceId, projectId: a.projectId, releaseId: v7.id, hostnames: ["x"] }));
    await systemDb.$transaction((tx) => confirmServedRelease(tx, a.projectId, v7.id));

    await systemDb.$transaction((tx) => setTargetRelease(tx, { workspaceId: a.workspaceId, projectId: a.projectId, releaseId: v8.id, hostnames: ["x"] }));
    await systemDb.$transaction((tx) => markPropagationFailed(tx, a.projectId)); // edge never confirmed
    let addr = await systemDb.siteAddress.findUniqueOrThrow({ where: { projectId: a.projectId } });
    expect(addr.servedReleaseId).toBe(v7.id);
    expect(addr.publishState).toBe("failed");

    await systemDb.$transaction((tx) => cancelTarget(tx, a.projectId));
    addr = await systemDb.siteAddress.findUniqueOrThrow({ where: { projectId: a.projectId } });
    expect(addr.targetReleaseId).toBe(v7.id);

    const outbox = await systemDb.outboxEvent.count({ where: { aggregateId: a.projectId, eventType: "edge.host_map.set" } });
    expect(outbox).toBe(2); // one per publish, written in the same transaction as the pointer
  });
});
