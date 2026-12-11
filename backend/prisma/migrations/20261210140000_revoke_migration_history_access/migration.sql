-- Prisma's migration history (_prisma_migrations) is for the migration owner only.
--
-- setup_roles.sql and docker/postgres-init grant DML on ALL TABLES, and set default
-- privileges for the migration owner, so the application roles (hms_app, app_user, or a
-- custom POSTGRES_APP_USER) also received SELECT/INSERT/UPDATE/DELETE on this table when
-- Prisma created it. The application never reads it; write access would let a compromised
-- app connection fake or erase which migrations ran. Every role other than the owner loses
-- its access here. Prisma runs this as the owner, which keeps full access.
DO $$
DECLARE
    g record;
BEGIN
    IF to_regclass('public._prisma_migrations') IS NULL THEN
        RETURN;
    END IF;
    FOR g IN
        SELECT DISTINCT a.grantee::regrole::text AS grantee
        FROM pg_catalog.pg_class c, aclexplode(c.relacl) a
        WHERE c.oid = 'public._prisma_migrations'::regclass
          AND a.grantee <> c.relowner
          AND a.grantee <> 0
    LOOP
        EXECUTE format('REVOKE ALL ON TABLE public._prisma_migrations FROM %s', g.grantee);
    END LOOP;
    REVOKE ALL ON TABLE public._prisma_migrations FROM PUBLIC;
END
$$;
