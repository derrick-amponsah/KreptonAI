-- Row-level security for Krepton AI (DB-08, KRE-SET-02, design review 9.2).
-- The API sets two transaction-local settings before any query:
--   app.user_id       the signed-in user
--   app.workspace_id  the active workspace (only one the user belongs to)
-- System jobs use the role krepton_system, which bypasses RLS and must re-check access in code.
-- Default deny: a table with RLS enabled and no matching policy returns no rows.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'krepton_app') THEN
    CREATE ROLE krepton_app LOGIN PASSWORD 'krepton';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'krepton_system') THEN
    CREATE ROLE krepton_system LOGIN PASSWORD 'krepton_system' BYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO krepton_app, krepton_system;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO krepton_app, krepton_system;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO krepton_app, krepton_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO krepton_app, krepton_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO krepton_app, krepton_system;

CREATE OR REPLACE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_workspace() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.workspace_id', true), '')::uuid $$;

-- Owners of the workspace see every project in it; others only projects assigned to them.
CREATE OR REPLACE FUNCTION can_see_project(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM workspace_members m
    WHERE m.workspace_id = app_workspace() AND m.user_id = app_user() AND m.role = 'owner'
  ) OR EXISTS (
    SELECT 1 FROM project_roles r
    WHERE r.project_id = p AND r.user_id = app_user() AND r.revoked_at IS NULL
  )
$$;

-- Workspace-level tables
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_member ON workspaces;
CREATE POLICY ws_member ON workspaces USING (
  EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id = workspaces.id AND m.user_id = app_user())
);
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS wm_same_ws ON workspace_members;
CREATE POLICY wm_same_ws ON workspace_members USING (workspace_id = app_workspace());
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_ws ON audit_log;
CREATE POLICY audit_ws ON audit_log USING (workspace_id = app_workspace());
ALTER TABLE outbox_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS outbox_ws ON outbox_events;
CREATE POLICY outbox_ws ON outbox_events USING (workspace_id = app_workspace());

-- Project-scoped tables with a project_id column
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['projects','briefs','pages','assets','releases','site_addresses',
                           'domains','enquiry_forms','enquiries','contact_links','store_settings','products','orders',
                           'customers','enquiry_messages','product_images','product_variants','collections',
                           'discounts','site_events','draft_changes']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_project ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_project ON %I USING (workspace_id = app_workspace() AND can_see_project(%s)) WITH CHECK (workspace_id = app_workspace() AND can_see_project(%s))',
      t,
      CASE WHEN t = 'projects' THEN 'id' ELSE 'project_id' END,
      CASE WHEN t = 'projects' THEN 'id' ELSE 'project_id' END);
  END LOOP;
END $$;

-- project_roles: you see your own grants, and owners see every grant in the workspace
ALTER TABLE project_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS roles_visible ON project_roles;
CREATE POLICY roles_visible ON project_roles USING (
  workspace_id = app_workspace() AND (user_id = app_user() OR EXISTS (
    SELECT 1 FROM workspace_members m WHERE m.workspace_id = app_workspace() AND m.user_id = app_user() AND m.role = 'owner'))
);

-- Child tables reach their project through a parent
ALTER TABLE page_sections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sections_via_page ON page_sections;
CREATE POLICY sections_via_page ON page_sections USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM pages p WHERE p.id = page_sections.page_id)
);
ALTER TABLE ai_suggestions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS suggestions_via_section ON ai_suggestions;
CREATE POLICY suggestions_via_section ON ai_suggestions USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM page_sections s WHERE s.id = ai_suggestions.section_id)
);
ALTER TABLE content_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS claims_via_section ON content_claims;
CREATE POLICY claims_via_section ON content_claims USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM page_sections s WHERE s.id = content_claims.section_id)
);
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS items_via_order ON order_items;
CREATE POLICY items_via_order ON order_items USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id)
);
ALTER TABLE product_collections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS prodcoll_via_product ON product_collections;
CREATE POLICY prodcoll_via_product ON product_collections USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM products p WHERE p.id = product_collections.product_id)
);
ALTER TABLE payment_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attempts_via_order ON payment_attempts;
CREATE POLICY attempts_via_order ON payment_attempts USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM orders o WHERE o.id = payment_attempts.order_id)
);
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS events_via_order ON payment_events;
CREATE POLICY events_via_order ON payment_events USING (
  workspace_id = app_workspace() AND EXISTS (SELECT 1 FROM orders o WHERE o.id = payment_events.order_id)
);

-- Account tables (sessions, sign-in identities, verification codes, terms acceptances) have no workspace.
-- Only the auth service touches them, through krepton_system; the request-scoped role gets no access at all.
REVOKE ALL ON user_identities, sessions, verification_tokens, terms_acceptances FROM krepton_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_identities, sessions, verification_tokens, terms_acceptances TO krepton_system;

-- Force RLS even for the table owner, so a misconfigured connection can't skip it.
-- workspace_members and project_roles are left unforced: can_see_project() (SECURITY DEFINER,
-- owned by the admin role that runs this file) must read them without re-entering their own policies.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('users', 'workspace_members', 'project_roles', 'user_identities', 'sessions', 'verification_tokens', 'terms_acceptances') AND tablename NOT LIKE '_prisma%'
  LOOP
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
