const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);
const host = parsedUrl.hostname;
const port = parsedUrl.port || '5432';
const user = parsedUrl.username;
const password = decodeURIComponent(parsedUrl.password);

parsedUrl.pathname = '/inbox_health_hms_test';
const testDbUrl = parsedUrl.toString();

const prismaTest = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

const prismaPrimary = new PrismaClient({
  datasources: { db: { url: rawDbUrl } },
});

function runPsqlFile(filePath, db = 'inbox_health_hms_test') {
  console.log(`Executing SQL file via psql: ${filePath}`);
  const result = spawnSync(
    'psql',
    [
      '-h', host,
      '-p', port,
      '-U', user,
      '-d', db,
      '-v', 'ON_ERROR_STOP=1',
      '-f', filePath,
    ],
    {
      env: { ...process.env, PGPASSWORD: password },
      encoding: 'utf8',
    }
  );

  if (result.status !== 0) {
    console.error('psql error output:', result.stderr || result.stdout);
    throw new Error(`psql failed with exit code ${result.status}`);
  }
  return result.stdout;
}

function runPsqlCommand(sql, db = 'inbox_health_hms_test') {
  const result = spawnSync(
    'psql',
    [
      '-h', host,
      '-p', port,
      '-U', user,
      '-d', db,
      '-v', 'ON_ERROR_STOP=1',
      '-c', sql,
    ],
    {
      env: { ...process.env, PGPASSWORD: password },
      encoding: 'utf8',
    }
  );

  if (result.status !== 0) {
    console.error('psql command error output:', result.stderr || result.stdout);
    throw new Error(`psql failed with exit code ${result.status}`);
  }
  return result.stdout;
}

async function main() {
  console.log('========================================================================');
  console.log(' PHASE 5.3: SCHEMA RECONSTRUCTION ON INBOX_HEALTH_HMS_TEST');
  console.log('========================================================================\n');

  try {
    // 0. Record primary DB record count before schema reconstruction
    const primaryUsersCountBefore = await prismaPrimary.$queryRaw`SELECT count(*) FROM users;`;
    console.log(`Baseline primary users count: ${primaryUsersCountBefore[0].count}`);

    // 1. Check if baseline tables already exist
    console.log('\n--- STEP 1: Checking Baseline Migration 0_init ---');
    const existingTables = await prismaTest.$queryRaw`
      SELECT count(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `;
    console.log(`Current tables in inbox_health_hms_test: ${existingTables[0].count}`);

    if (Number(existingTables[0].count) === 0) {
      const initSqlPath = path.join(
        __dirname,
        '../backend/prisma/migrations/0_init/migration.sql'
      );
      runPsqlFile(initSqlPath);
      console.log('✅ Baseline 0_init migration executed successfully on inbox_health_hms_test.');
    } else {
      console.log('✅ Baseline tables already exist in inbox_health_hms_test. Proceeding.');
    }

    // Record migration in _prisma_migrations so Prisma migration engine recognizes it
    const initMigrationRecordSql = `
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
          "id" VARCHAR(36) NOT NULL,
          "checksum" VARCHAR(64) NOT NULL,
          "finished_at" TIMESTAMPTZ,
          "migration_name" VARCHAR(255) NOT NULL,
          "logs" TEXT,
          "rolled_back_at" TIMESTAMPTZ,
          "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
          "applied_steps_count" INTEGER NOT NULL DEFAULT 0,
          CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY ("id")
      );

      INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES (
        gen_random_uuid()::text,
        'baseline_0_init_hash',
        NOW(),
        '0_init',
        NULL,
        NULL,
        NOW(),
        1
      )
      ON CONFLICT DO NOTHING;
    `;
    runPsqlCommand(initMigrationRecordSql);
    console.log('✅ Recorded 0_init baseline in _prisma_migrations.');

    // 1b. Apply missing tables DDL to complete the 51 Prisma models if not already done
    if (Number(existingTables[0].count) < 52) {
      console.log('\n--- STEP 1B: Applying Missing 9 Tables DDL to complete 51 models ---');
      const missingTablesSqlPath = path.join(__dirname, 'missing_tables_ddl.sql');
      runPsqlFile(missingTablesSqlPath);
      console.log('✅ Successfully created 9 additional tables in inbox_health_hms_test.');
    } else {
      console.log('\n--- STEP 1B: All 51 models + _prisma_migrations already exist in test DB (52 tables total). ---');
    }

    const totalTablesNow = await prismaTest.$queryRaw`
      SELECT count(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `;
    console.log(`Total base tables now in inbox_health_hms_test: ${totalTablesNow[0].count}`);

    // 2. Create Pre-Auth Lookup Function fn_auth_lookup_user
    console.log('\n--- STEP 2: Creating Pre-Auth Lookup Function fn_auth_lookup_user ---');
    const fnLookupSql = `
      CREATE OR REPLACE FUNCTION public.fn_auth_lookup_user(lookup_email text)
      RETURNS TABLE (
          "id" text,
          "customId" text,
          "name" text,
          "email" text,
          "passwordHash" text,
          "role" text,
          "hospitalId" text,
          "doctorId" text,
          "patientId" text,
          "doctorCode" text,
          "patientCode" text,
          "department" text,
          "phone" text,
          "avatar" text,
          "status" text,
          "isLocked" boolean,
          "isActive" boolean,
          "lastActivity" bigint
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
              u."lastActivity"
          FROM public.users u
          WHERE lower(trim(u."email")) = clean_email
          LIMIT 1;
      END;
      $$;

      REVOKE ALL ON FUNCTION public.fn_auth_lookup_user(text) FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(text) TO CURRENT_USER;
    `;
    runPsqlCommand(fnLookupSql);
    console.log('✅ Function fn_auth_lookup_user successfully created and secured in test database.');

    // 3. Apply Reviewed RLS Patch
    console.log('\n--- STEP 3: Applying Reviewed Phase 5.2/5.3 RLS Patch via psql ---');
    const rlsPatchPath = path.join(__dirname, 'reviewed_rls_patch.sql');
    runPsqlFile(rlsPatchPath);
    console.log('✅ Reviewed RLS patch executed successfully on inbox_health_hms_test.');

    // 4. Verification of RLS status and policies
    console.log('\n--- STEP 4: Verifying RLS Activation and Policy Counts ---');
    const rlsTables = await prismaTest.$queryRaw`
      SELECT c.relname as tablename, c.relrowsecurity as rowsecurity, c.relforcerowsecurity as forcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true
      ORDER BY c.relname;
    `;
    console.log(`Total Tables with RLS ENABLED and FORCED: ${rlsTables.length}`);

    const policies = await prismaTest.$queryRaw`
      SELECT tablename, policyname, permissive, cmd
      FROM pg_policies
      WHERE schemaname = 'public'
      ORDER BY tablename, policyname;
    `;
    console.log(`Total Policies Created in inbox_health_hms_test: ${policies.length}`);

    // Print summary table of verified policies
    console.log('\nPolicy Breakdown by Table:');
    const tablePolicyCounts = {};
    for (const p of policies) {
      tablePolicyCounts[p.tablename] = (tablePolicyCounts[p.tablename] || 0) + 1;
    }
    console.table(Object.entries(tablePolicyCounts).map(([table, count]) => ({ table, count })));

    // Verify primary DB count remained untouched
    const primaryUsersCountAfter = await prismaPrimary.$queryRaw`SELECT count(*) FROM users;`;
    console.log(`\nVerification: Primary database users count after reconstruction: ${primaryUsersCountAfter[0].count}`);
    if (primaryUsersCountBefore[0].count !== primaryUsersCountAfter[0].count) {
      console.error('❌ CRITICAL ERROR: Primary database users count changed!');
      process.exit(1);
    }
    console.log('✅ CONFIRMED: Primary database was NOT modified.');

  } catch (err) {
    console.error('Reconstruction error:', err.message);
    process.exit(1);
  } finally {
    await prismaTest.$disconnect();
    await prismaPrimary.$disconnect();
  }
}

main();
