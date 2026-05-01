-- ───────── Enable Row-Level Security ─────────
-- Pattern: each multi-tenant table gets RLS + a policy that uses
-- current_setting('app.tenant_id', true) to filter rows.
--
-- The application sets this via SET LOCAL app.tenant_id = '<id>' inside
-- a transaction (handled by TenantAwarePrismaService in Phase D2 task).

-- Helper function: returns current tenant from session, NULL if unset
CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS text AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')
$$ LANGUAGE sql STABLE;

-- ─── users table ───
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_tenant_isolation ON users
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL  -- bypass when no tenant set (super-admin/seed)
  );

-- ─── refresh_tokens ───
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY refresh_tokens_tenant_isolation ON refresh_tokens
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL
  );

-- ─── device_tokens ───
ALTER TABLE device_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY device_tokens_tenant_isolation ON device_tokens
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL
  );

-- ─── otp_challenges ───
ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY otp_challenges_tenant_isolation ON otp_challenges
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL
  );

-- ─── tenant_usage ───
ALTER TABLE tenant_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_usage_isolation ON tenant_usage
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL
  );

-- ─── tenant_subscriptions ───
ALTER TABLE tenant_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_subscriptions_isolation ON tenant_subscriptions
  USING (
    "tenantId" = app_current_tenant()
    OR app_current_tenant() IS NULL
  );

-- ─── tenant_invoices (scoped via subscription) ───
ALTER TABLE tenant_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_invoices_isolation ON tenant_invoices
  USING (
    EXISTS (
      SELECT 1 FROM tenant_subscriptions s
      WHERE s.id = tenant_invoices."subscriptionId"
      AND (s."tenantId" = app_current_tenant() OR app_current_tenant() IS NULL)
    )
  );

-- ─── tenants and tenant_countries: explicitly NOT scoped (global access for super-admin lookups) ───
-- Tenants table is the entity itself; access controlled at app layer
-- Tenant Countries: scoped via tenant_id composite key but app handles auth
