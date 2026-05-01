-- ───────── Force Row-Level Security + non-bypass app role ─────────
-- Postgres: a role with SUPERUSER or BYPASSRLS bypasses RLS even when the
-- table is FORCED. The migrator role (`delivary`) is a superuser so it can
-- create extensions and run DDL. To get real RLS enforcement we create a
-- separate `delivary_app` role with NOSUPERUSER NOBYPASSRLS, grant it the
-- minimum privileges to operate on the schema, and have the application
-- `SET LOCAL ROLE delivary_app` within transactions where tenant isolation
-- must be enforced (see TenantAwarePrismaService.runWithTenantContext).
--
-- This mirrors production deployment posture: the connection string is
-- the migrator/superuser, but every per-request transaction downgrades to
-- a role that is subject to RLS.

-- 1. Create the app role if it does not already exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'delivary_app') THEN
    CREATE ROLE delivary_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  ELSE
    -- Ensure flags are set even if a previous migration created the role
    -- with the default settings.
    ALTER ROLE delivary_app NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

-- 2. Grant schema usage and DML privileges on every existing public table.
GRANT USAGE ON SCHEMA public TO delivary_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO delivary_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO delivary_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO delivary_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO delivary_app;

-- 3. The migrator role must be able to SET ROLE delivary_app inside a
--    transaction. GRANT membership.
GRANT delivary_app TO delivary;

-- 4. FORCE RLS on every multi-tenant table.
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE device_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_usage FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_invoices FORCE ROW LEVEL SECURITY;
