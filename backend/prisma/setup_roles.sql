-- ==============================================================================
-- Least-Privilege PostgreSQL Runtime Application Role Setup
-- For Healthcare Management System (HMS)
-- ==============================================================================
--
-- Run with psql (10 or later), connected to the target database as the cluster
-- superuser or the migration owner:
--
--   psql -h <host> -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 \
--        -v hms_app_password="$HMS_APP_PASSWORD" \
--        -v app_user_password="$APP_USER_PASSWORD" \
--        -v migration_owner=postgres \
--        -f backend/prisma/setup_roles.sql
--
-- Variables (all optional):
--   hms_app_password   Gives hms_app LOGIN with this password. Without it,
--   app_user_password  the role is created NOLOGIN: it can still be reached with
--                      SET ROLE (the backend does SET LOCAL ROLE app_user on a
--                      superuser connection) but no one can log in as it.
--                      Passing a password again on a re-run rotates it.
--                      A password that is given must be at least 16
--                      characters: an empty one (e.g. from an unset shell
--                      variable) stops the script instead of being ignored.
--   migration_owner    The role that runs migrations and so owns new tables;
--                      default privileges are set for this role. Defaults to
--                      the role running this script.
--
-- A login role is never left without a password: at the end, either role
-- still able to log in with no password is switched to NOLOGIN.
--
-- Note: ALTER ROLE ... PASSWORD is sent as a statement, so with
-- log_statement = 'all' or 'ddl' the password reaches the server log. Lower
-- log_statement for this session or rotate afterwards if that applies.
-- ==============================================================================

\set ON_ERROR_STOP on

\if :{?migration_owner}
\else
\set migration_owner :USER
\endif

-- 1. Create the dedicated application role 'hms_app' (and legacy alias 'app_user').
--    New roles start NOLOGIN; LOGIN is granted below only together with a password.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'hms_app') THEN
        CREATE ROLE hms_app WITH NOLOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
        CREATE ROLE app_user WITH NOLOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
    END IF;
END
$$;

-- Re-assert the attributes in case a role was created or altered elsewhere.
ALTER ROLE hms_app WITH NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE app_user WITH NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

-- 2. Passwords: LOGIN only with a password.
--    \if :{?var} is true for a variable set to an empty string (-v hms_app_password=
--    with an unset shell variable), and PostgreSQL treats PASSWORD '' as "no password".
--    A password that is given must therefore be checked: an empty or short one stops the
--    script (ON_ERROR_STOP) before any role is changed.
\if :{?hms_app_password}
SELECT length(:'hms_app_password') >= 16 AS hms_app_password_ok \gset
\if :hms_app_password_ok
\else
DO $$ BEGIN RAISE EXCEPTION 'setup_roles: hms_app_password is empty or shorter than 16 characters'; END $$;
\endif
\endif
\if :{?app_user_password}
SELECT length(:'app_user_password') >= 16 AS app_user_password_ok \gset
\if :app_user_password_ok
\else
DO $$ BEGIN RAISE EXCEPTION 'setup_roles: app_user_password is empty or shorter than 16 characters'; END $$;
\endif
\endif

\if :{?hms_app_password}
ALTER ROLE hms_app WITH LOGIN PASSWORD :'hms_app_password';
\else
\echo 'setup_roles: no hms_app_password given; hms_app keeps no new password (NOLOGIN unless it already has one).'
\endif

\if :{?app_user_password}
ALTER ROLE app_user WITH LOGIN PASSWORD :'app_user_password';
\else
\echo 'setup_roles: no app_user_password given; app_user keeps no new password (NOLOGIN unless it already has one).'
\endif

-- Allow cluster superuser / migration owner to switch role to hms_app / app_user when testing RLS
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'postgres') THEN
        GRANT hms_app TO postgres;
        GRANT app_user TO postgres;
    END IF;
    IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'postgres_test') THEN
        GRANT hms_app TO postgres_test;
        GRANT app_user TO postgres_test;
    END IF;
END
$$;

-- 3. Database connection
GRANT CONNECT ON DATABASE :"DBNAME" TO hms_app, app_user;

-- 4. Revoke DDL & cluster privileges
REVOKE ALL ON SCHEMA public FROM hms_app, app_user;
REVOKE CREATE ON SCHEMA public FROM hms_app, app_user;

-- 5. Grant schema usage and DML permissions (least privilege: NO DDL, NO TRUNCATE)
GRANT USAGE ON SCHEMA public TO hms_app, app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO hms_app, app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO hms_app, app_user;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO hms_app, app_user;

-- The grant above covers every table, including Prisma's migration history. The
-- application never reads it, and write access would let it fake or erase which
-- migrations ran. (Migration 20261210140000 revokes it again where default privileges
-- granted it when Prisma created the table.)
DO $$
BEGIN
    IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
        REVOKE ALL ON TABLE public._prisma_migrations FROM hms_app, app_user;
    END IF;
END
$$;

-- 6. Default privileges for objects the migration owner creates later.
--    Default privileges apply per creating role, so they are set explicitly
--    FOR ROLE the migration owner rather than for whoever runs this script.
ALTER DEFAULT PRIVILEGES FOR ROLE :"migration_owner" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hms_app, app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE :"migration_owner" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO hms_app, app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE :"migration_owner" IN SCHEMA public GRANT EXECUTE ON ROUTINES TO hms_app, app_user;

-- 7. Never leave a passwordless login role (e.g. one created by an earlier
--    version of this script). pg_authid is readable only by superusers.
DO $$
DECLARE
    r record;
BEGIN
    IF NOT (SELECT rolsuper FROM pg_catalog.pg_roles WHERE rolname = current_user) THEN
        RAISE WARNING 'setup_roles: not a superuser, so could not check hms_app/app_user for login without a password; check them manually.';
        RETURN;
    END IF;
    FOR r IN EXECUTE $q$
        SELECT rolname FROM pg_catalog.pg_authid
        WHERE rolname IN ('hms_app', 'app_user') AND rolcanlogin AND rolpassword IS NULL
    $q$ LOOP
        EXECUTE format('ALTER ROLE %I NOLOGIN', r.rolname);
        RAISE NOTICE 'setup_roles: % could log in without a password; set to NOLOGIN.', r.rolname;
    END LOOP;
END
$$;
