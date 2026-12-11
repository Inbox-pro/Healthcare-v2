-- Development only (docker-compose.yml). Runs once, when the postgres_data volume is empty,
-- before 01_rls_policies.sql. Creates the extra databases named in the .env.example files:
--   inbox_health_hms_test    TEST_DATABASE_URL (apply migrations to it before running tests)
--   inbox_health_hms_shadow  SHADOW_DATABASE_URL (Prisma's shadow database for `prisma migrate dev`)
CREATE DATABASE inbox_health_hms_test;
CREATE DATABASE inbox_health_hms_shadow;
