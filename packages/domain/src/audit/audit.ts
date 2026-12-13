import type { Tx } from "@krepton/db";

export interface AuditEntry {
  workspaceId: string;
  projectId?: string;
  actorId: string;
  action: string; // e.g. "site.published", "role.revoked"
  targetType: string;
  targetId?: string;
  detail?: Record<string, unknown>;
}

/** Records who did what. Release history (COL-02) reads from this table. */
export async function audit(tx: Tx, e: AuditEntry): Promise<void> {
  await tx.auditLog.create({
    data: {
      workspaceId: e.workspaceId,
      projectId: e.projectId,
      actorId: e.actorId,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      detailJson: (e.detail ?? {}) as object,
    },
  });
}
