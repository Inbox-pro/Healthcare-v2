-- Migration: 20261023130000_add_preauth_lookup_function
-- Description: Adds SECURITY DEFINER function public.fn_auth_lookup_user for pre-auth login lookups under RLS

CREATE OR REPLACE FUNCTION public.fn_auth_lookup_user(lookup_email text)
RETURNS TABLE(
    id text,
    "customId" text,
    name text,
    email text,
    "passwordHash" text,
    role text,
    "roleId" text,
    "hospitalId" text,
    "doctorId" text,
    "patientId" text,
    "doctorCode" text,
    "patientCode" text,
    department text,
    phone text,
    avatar text,
    status text,
    "isLocked" boolean,
    "isActive" boolean,
    "lastActivity" bigint,
    "createdAt" timestamp without time zone,
    "updatedAt" timestamp without time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    clean_email text;
BEGIN
    clean_email := lower(trim(lookup_email));
    IF clean_email IS NULL OR clean_email = '' THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT 
        u."id"::text,
        u."customId"::text,
        u."name"::text,
        u."email"::text,
        u."passwordHash"::text,
        u."role"::text,
        u."roleId"::text,
        u."hospitalId"::text,
        u."doctorId"::text,
        u."patientId"::text,
        u."doctorCode"::text,
        u."patientCode"::text,
        u."department"::text,
        u."phone"::text,
        u."avatar"::text,
        u."status"::text,
        u."isLocked",
        u."isActive",
        u."lastActivity",
        u."createdAt",
        u."updatedAt"
    FROM public.users u
    WHERE lower(trim(u."email")) = clean_email
    LIMIT 1;
END;
$$;

-- Restrict execution to authorized application roles only
REVOKE ALL ON FUNCTION public.fn_auth_lookup_user(TEXT) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hms_isolated_test_user') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(TEXT) TO hms_isolated_test_user;';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(TEXT) TO app_user;';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(TEXT) TO postgres;';
  END IF;
END $$;

