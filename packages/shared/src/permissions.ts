import type { Action, ProjectRole } from "./roles";

// Single source of truth for what each role may do (PRD section 9, KRE-COL-01).
// Editors can't publish by default; reviewers are read-only; finance needs an explicit grant.
const MATRIX: Record<ProjectRole, readonly Action[]> = {
  owner: [
    "project.view", "project.edit", "brief.edit", "ai.generate", "preview.view", "preview.share",
    "site.publish", "site.take_offline", "domain.manage", "enquiry.read", "catalog.manage",
    "order.read", "order.fulfil", "roles.manage",
  ],
  editor: ["project.view", "project.edit", "brief.edit", "ai.generate", "preview.view"],
  publisher: ["project.view", "preview.view", "preview.share", "site.publish", "site.take_offline", "domain.manage"],
  reviewer: ["project.view", "preview.view"],
  merchant_operator: ["project.view", "catalog.manage", "order.read", "order.fulfil", "enquiry.read"],
};

export interface Grant {
  role: ProjectRole;
  financeAccess: boolean;
}

export function can(grants: Grant[], action: Action): boolean {
  if (action === "finance.export") return grants.some((g) => g.financeAccess || g.role === "owner");
  return grants.some((g) => MATRIX[g.role].includes(action));
}

export function actionsFor(role: ProjectRole): readonly Action[] {
  return MATRIX[role];
}
