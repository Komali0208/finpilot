-- FinPilot one-time database setup. Run as a PostgreSQL superuser (e.g. postgres).
--
-- Do not run this file directly: `npm run db:setup-sql` renders it into
-- scripts/db/setup.local.sql (git-ignored) with the passwords from your .env.
--
-- It only ADDS two roles and two databases. It never changes or drops any
-- existing role, database or server setting, and it is safe to run again.

\set ON_ERROR_STOP on

-- Schema owner: runs migrations. Not a superuser, cannot bypass RLS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finpilot_owner') THEN
    CREATE ROLE finpilot_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      PASSWORD '__OWNER_PASSWORD__';
  END IF;
END
$$;

-- Application role: used by the web app at runtime. Owns nothing, cannot
-- bypass RLS, receives only SELECT/INSERT/UPDATE/DELETE on the app tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finpilot_app') THEN
    CREATE ROLE finpilot_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT
      PASSWORD '__APP_PASSWORD__';
  END IF;
END
$$;

SELECT 'CREATE DATABASE finpilot OWNER finpilot_owner ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'finpilot') \gexec

SELECT 'CREATE DATABASE finpilot_test OWNER finpilot_owner ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'finpilot_test') \gexec

REVOKE ALL ON DATABASE finpilot FROM PUBLIC;
REVOKE ALL ON DATABASE finpilot_test FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE finpilot TO finpilot_owner, finpilot_app;
GRANT CONNECT, TEMPORARY ON DATABASE finpilot_test TO finpilot_owner, finpilot_app;

\echo 'FinPilot roles and databases are ready.'
