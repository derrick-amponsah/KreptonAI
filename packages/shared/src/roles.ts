// Roles from PRD section 9.
export const PROJECT_ROLES = ["owner", "editor", "publisher", "reviewer", "merchant_operator"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const ACTIONS = [
  "project.view",
  "project.edit",
  "brief.edit",
  "ai.generate",
  "preview.view",
  "preview.share",
  "site.publish",
  "site.take_offline",
  "domain.manage",
  "enquiry.read",
  "catalog.manage",
  "order.read",
  "order.fulfil",
  "finance.export",
  "roles.manage",
] as const;
export type Action = (typeof ACTIONS)[number];
