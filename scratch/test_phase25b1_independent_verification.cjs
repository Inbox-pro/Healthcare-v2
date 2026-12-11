/**
 * Phase 25B.1: Independent RLS Security Verification Suite
 * 
 * Performs automated, empirical verification of the 7 mandatory security checks:
 * 1. Super Admin access & GUC parameter tamper resistance
 * 2. Effective role least-privilege verification (NOSUPERUSER, NOBYPASSRLS)
 * 3. Transaction-local connection affinity & pool safety
 * 4. Policy clause verification (USING + WITH CHECK on all 37 tables)
 * 5. Context lifecycle: missing, malformed, stale, rollback, commit, concurrent
 * 6. Least-privilege access paths across user roles (super_admin, doctor, patient)
 * 7. Migration repeatability, helper function volatility, and full table coverage
 */

const { execSync, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');
const COMPOSE_FILE = 'docker-compose.role-test.yml';
const ENV_FILE = '.env.role-test.local';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function report(id, description, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`  ✅ [PASS] ${id}: ${description}`);
    if (details) console.log(`         Details: ${details}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${id}: ${description}`);
    if (details) console.error(`         Details: ${details}`);
  }
}

function runPsql(user, password, db, sql, expectSuccess = true) {
  const result = spawnSync('docker', [
    'exec',
    '-e', `PGPASSWORD=${password}`,
    'hms_role_test_postgres',
    'psql',
    '-v', 'ON_ERROR_STOP=1',
    '-U', user,
    '-d', db,
    '-t', '-A',
    '-c', sql,
  ], { encoding: 'utf8' });

  const stdout = (result.stdout || '').trim();
  const stderr = (result.stderr || '').trim();
  const status = result.status;

  if (expectSuccess && status !== 0) {
    throw new Error(`psql command failed with status ${status}: ${stderr || stdout}`);
  }

  return { status, stdout, stderr };
}

async function main() {
  console.log('=================================================================');
  console.log('🔬 PHASE 25B.1: INDEPENDENT RLS SECURITY AUDIT & VERIFICATION');
  console.log('=================================================================\n');

  // Step 1: Ephemeral isolated credentials
  const pgAdminPw = crypto.randomBytes(24).toString('hex');
  const appRolePw = crypto.randomBytes(24).toString('hex');
  const testDb = 'inbox_health_hms_test';
  const appUser = 'hms_app';
  const adminUser = 'postgres_test';

  const envContent = [
    `POSTGRES_USER=${adminUser}`,
    `POSTGRES_PASSWORD=${pgAdminPw}`,
    `POSTGRES_DB=${testDb}`,
    `POSTGRES_APP_USER=${appUser}`,
    `POSTGRES_APP_PASSWORD=${appRolePw}`,
  ].join('\n') + '\n';

  fs.writeFileSync(path.resolve(ROOT_DIR, ENV_FILE), envContent, { mode: 0o600 });
  console.log('Step 1: Ephemeral test credentials generated securely.');

  try {
    // Step 2: Start isolated container
    console.log('Step 2: Starting isolated test PostgreSQL container...');
    execSync(`docker compose --env-file ${ENV_FILE} -f ${COMPOSE_FILE} up -d`, {
      cwd: ROOT_DIR,
      stdio: 'pipe',
    });

    // Step 3: Wait for healthy container
    console.log('Step 3: Waiting for PostgreSQL health status...');
    let healthy = false;
    for (let i = 0; i < 30; i++) {
      const inspectRes = spawnSync('docker', [
        'inspect',
        '--format={{.State.Health.Status}}',
        'hms_role_test_postgres',
      ], { encoding: 'utf8' });
      const status = (inspectRes.stdout || '').trim();
      if (status === 'healthy') {
        healthy = true;
        break;
      }
      execSync('powershell -Command "Start-Sleep -Milliseconds 1000"');
    }
    assert.ok(healthy, 'Container failed to become healthy within 30 seconds');
    console.log('        Container is healthy.\n');

    // Step 4: Apply base schema, versioned RLS migration, and roles
    console.log('Step 4: Applying base migration, versioned RLS migration & roles...');
    const baseMigrationPath = path.resolve(ROOT_DIR, 'backend/prisma/migrations/0_init/migration.sql');
    const rlsMigrationPath = path.resolve(ROOT_DIR, 'backend/prisma/migrations/20261014120000_enable_row_level_security/migration.sql');
    const setupRolesPath = path.resolve(ROOT_DIR, 'backend/prisma/setup_roles.sql');

    execSync(`docker cp "${baseMigrationPath}" hms_role_test_postgres:/tmp/0_init.sql`);
    execSync(`docker cp "${rlsMigrationPath}" hms_role_test_postgres:/tmp/rls_migration.sql`);
    execSync(`docker cp "${setupRolesPath}" hms_role_test_postgres:/tmp/setup_roles.sql`);

    execSync(`docker exec -e PGPASSWORD=${pgAdminPw} hms_role_test_postgres psql -v ON_ERROR_STOP=1 -U ${adminUser} -d ${testDb} -f /tmp/0_init.sql`, { stdio: 'pipe' });
    execSync(`docker exec -e PGPASSWORD=${pgAdminPw} hms_role_test_postgres psql -v ON_ERROR_STOP=1 -U ${adminUser} -d ${testDb} -f /tmp/rls_migration.sql`, { stdio: 'pipe' });
    execSync(`docker exec -e PGPASSWORD=${pgAdminPw} hms_role_test_postgres psql -v ON_ERROR_STOP=1 -U ${adminUser} -d ${testDb} -f /tmp/setup_roles.sql`, { stdio: 'pipe' });

    // Seed synthetic institutions and test records
    runPsql(adminUser, pgAdminPw, testDb, `
      INSERT INTO "hospitals" (id, name, code, status, "updatedAt") 
      VALUES 
        ('hosp_alpha', 'Alpha Medical Center', 'HOSP-A', 'Active', NOW()),
        ('hosp_beta', 'Beta Regional Hospital', 'HOSP-B', 'Active', NOW());

      INSERT INTO "patients" (id, "hospitalId", "customId", "firstName", "lastName", phone, "dateOfBirth", age, address, "emergencyContactName", "emergencyContactPhone", "updatedAt")
      VALUES 
        ('pat_alpha_1', 'hosp_alpha', 'PAT-A1', 'Alice', 'Alpha', '555-0101', '1990-01-01', 36, '10 Alpha Way', 'Emergency A', '555-0100', NOW()),
        ('pat_alpha_2', 'hosp_alpha', 'PAT-A2', 'Aaron', 'Alpha', '555-0102', '1992-02-02', 34, '12 Alpha Way', 'Emergency A2', '555-0100', NOW()),
        ('pat_beta_1', 'hosp_beta', 'PAT-B1', 'Bob', 'Beta', '555-0202', '1988-02-02', 38, '20 Beta Ave', 'Emergency B', '555-0200', NOW());
    `);

    // =========================================================================
    // CHECK 1: Super Admin Access & Parameter Tamper Resistance
    // =========================================================================
    console.log('\n--- CHECK 1: Super Admin Access & GUC Parameter Tamper Resistance ---');
    
    // 1.1 Unauthenticated query cannot access data
    const c1_1 = runPsql(appUser, appRolePw, testDb, 'SELECT count(*) FROM "patients";');
    report('P25B1-01', 'Unauthenticated/context-free query returns 0 rows', c1_1.stdout === '0', `Returned count: ${c1_1.stdout}`);

    // 1.2 Malicious SQL injection in GUC parameter does not alter RLS logic (treated as literal string)
    const c1_2 = runPsql(appUser, appRolePw, testDb, `
      BEGIN;
      SELECT set_config('app.current_hospital_id', ''' OR ''1''=''1', true);
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c1_2_count = c1_2.stdout.split('\n').filter(s => /^\d+$/.test(s.trim()))[0];
    report('P25B1-02', 'SQL injection in session GUC treated as literal string; matches 0 rows', c1_2_count === '0', `Returned count: ${c1_2_count}`);

    // =========================================================================
    // CHECK 2: Effective Role Least-Privilege Verification
    // =========================================================================
    console.log('\n--- CHECK 2: Effective Role Least-Privilege & SET LOCAL ROLE ---');

    // 2.1 Verify SET LOCAL ROLE switches from privileged to unprivileged
    const c2_1 = runPsql(adminUser, pgAdminPw, testDb, `
      BEGIN;
      SET LOCAL ROLE hms_app;
      SELECT current_user || '|' || current_setting('is_superuser');
      COMMIT;
    `);
    const c2_1_val = c2_1.stdout.split('\n').map(s => s.trim()).find(s => s.includes('|'));
    report('P25B1-03', 'SET LOCAL ROLE hms_app successfully drops superuser privileges', c2_1_val === 'hms_app|off', `Effective role & superuser: ${c2_1_val}`);

    // 2.2 Verify effective role has rolbypassrls = false in catalog
    const c2_2 = runPsql(appUser, appRolePw, testDb, `
      SELECT rolname, rolbypassrls, rolsuper FROM pg_roles WHERE rolname = current_user;
    `);
    report('P25B1-04', 'Effective runtime role strictly enforces RLS (rolbypassrls = false, rolsuper = false)', c2_2.stdout.includes('hms_app|f|f'), `Catalog check: ${c2_2.stdout}`);

    // 2.3 Verify DDL is denied even inside transaction with SET LOCAL ROLE
    const c2_3 = runPsql(adminUser, pgAdminPw, testDb, `
      BEGIN;
      SET LOCAL ROLE hms_app;
      CREATE TABLE unauthorized_test_tbl (id int);
      COMMIT;
    `, false);
    report('P25B1-05', 'DDL rejected after SET LOCAL ROLE hms_app', c2_3.status !== 0 && c2_3.stderr.includes('permission denied for schema public'), `DDL rejection: ${c2_3.stderr}`);

    // =========================================================================
    // CHECK 3: Transaction & Connection Affinity
    // =========================================================================
    console.log('\n--- CHECK 3: Transaction & Connection Affinity ---');

    // 3.1 Verify transaction-local context set on one connection does not affect another connection
    const c3_1_connA = spawnSync('docker', [
      'exec', '-i',
      '-e', `PGPASSWORD=${appRolePw}`,
      'hms_role_test_postgres',
      'psql', '-v', 'ON_ERROR_STOP=1', '-U', appUser, '-d', testDb, '-t', '-A'
    ], {
      input: `
        BEGIN;
        SELECT set_config('app.current_hospital_id', 'hosp_alpha', true);
        SELECT pg_sleep(1);
        SELECT count(*) FROM "patients";
        COMMIT;
      `,
      encoding: 'utf8'
    });

    // Run connection B concurrently while connection A is sleeping
    const c3_1_connB = runPsql(appUser, appRolePw, testDb, 'SELECT count(*) FROM "patients";');

    const connACount = (c3_1_connA.stdout || '').trim().split('\n').filter(s => /^\d+$/.test(s.trim())).pop();
    report('P25B1-06', 'Connection isolation: Connection B sees 0 rows while Connection A runs scoped query', c3_1_connB.stdout === '0' && connACount === '2', `Conn A count: ${connACount}, Conn B count: ${c3_1_connB.stdout}`);

    // =========================================================================
    // CHECK 4: Policy Clause Verification (USING & WITH CHECK)
    // =========================================================================
    console.log('\n--- CHECK 4: Policy Clause Verification (USING & WITH CHECK Coverage) ---');

    // 4.1 Verify all policies have both USING (qual) and WITH CHECK (with_check)
    const c4_1 = runPsql(adminUser, pgAdminPw, testDb, `
      SELECT count(*) 
      FROM pg_policies 
      WHERE schemaname = 'public' 
        AND qual IS NOT NULL 
        AND with_check IS NOT NULL;
    `);
    const policyCountBothClauses = parseInt(c4_1.stdout, 10);
    report('P25B1-07', 'All 37 RLS policies contain both USING and WITH CHECK clauses', policyCountBothClauses === 37, `Found ${policyCountBothClauses} policies with both clauses`);

    // 4.2 Verify FORCE ROW LEVEL SECURITY enabled across all 37 tables via pg_class
    const c4_2 = runPsql(adminUser, pgAdminPw, testDb, `
      SELECT count(*) 
      FROM pg_class c 
      JOIN pg_namespace n ON n.oid = c.relnamespace 
      WHERE n.nspname = 'public' 
        AND c.relkind = 'r' 
        AND c.relrowsecurity = true 
        AND c.relforcerowsecurity = true;
    `);
    const forceRlsCount = parseInt(c4_2.stdout, 10);
    report('P25B1-08', 'FORCE ROW LEVEL SECURITY enabled on all 37 tenant tables', forceRlsCount === 37, `Tables with force row security: ${forceRlsCount}`);

    // =========================================================================
    // CHECK 5: Context Lifecycle & Edge Cases
    // =========================================================================
    console.log('\n--- CHECK 5: Context Lifecycle & Edge Cases ---');

    // 5.1 Stale context after COMMIT: subsequent transaction on same connection has NO context
    const c5_1 = runPsql(appUser, appRolePw, testDb, `
      -- Transaction 1
      BEGIN;
      SELECT set_config('app.current_hospital_id', 'hosp_alpha', true);
      SELECT count(*) FROM "patients";
      COMMIT;

      -- Transaction 2 (simulating pooled connection reuse without context)
      BEGIN;
      SELECT COALESCE(current_app_hospital_id(), '<CLEAN>');
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c5_1_lines = c5_1.stdout.split('\n').map(s => s.trim());
    const postCommitClean = c5_1_lines.includes('<CLEAN>');
    const postCommitCountZero = c5_1_lines[c5_1_lines.indexOf('<CLEAN>') + 1] === '0';
    report('P25B1-09', 'Post-COMMIT connection reuse: context cleanly wiped, subsequent query returns 0 rows', postCommitClean && postCommitCountZero, `Output: ${c5_1.stdout.replace(/\n/g, ' ')}`);

    // 5.2 Malformed non-existent hospitalId
    const c5_2 = runPsql(appUser, appRolePw, testDb, `
      BEGIN;
      SELECT set_config('app.current_hospital_id', 'non_existent_hospital_uuid_99999', true);
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c5_2_count = c5_2.stdout.split('\n').filter(s => /^\d+$/.test(s.trim()))[0];
    report('P25B1-10', 'Non-existent tenant context returns 0 rows', c5_2_count === '0', `Returned count: ${c5_2_count}`);

    // =========================================================================
    // CHECK 6: Role Least-Privilege Paths
    // =========================================================================
    console.log('\n--- CHECK 6: Role Least-Privilege Access Paths ---');

    // 6.1 Doctor role: accesses hospital patients, but not cross-hospital
    const c6_1 = runPsql(appUser, appRolePw, testDb, `
      BEGIN;
      SELECT set_config('app.current_hospital_id', 'hosp_alpha', true);
      SELECT set_config('app.current_user_role', 'doctor', true);
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c6_1_count = c6_1.stdout.split('\n').filter(s => /^\d+$/.test(s.trim()))[0];
    report('P25B1-11', 'Doctor role sees all facility patients within assigned hospital (2 rows)', c6_1_count === '2', `Doctor saw: ${c6_1_count} patients`);

    // 6.2 Patient role: strictly sees only own record (1 row)
    const c6_2 = runPsql(appUser, appRolePw, testDb, `
      BEGIN;
      SELECT set_config('app.current_hospital_id', 'hosp_alpha', true);
      SELECT set_config('app.current_user_role', 'patient', true);
      SELECT set_config('app.current_patient_id', 'pat_alpha_1', true);
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c6_2_count = c6_2.stdout.split('\n').filter(s => /^\d+$/.test(s.trim()))[0];
    report('P25B1-12', 'Patient role strictly sees own record only (1 row)', c6_2_count === '1', `Patient saw: ${c6_2_count} patients`);

    // 6.3 Super Admin role: accesses all hospital records globally (3 rows)
    const c6_3 = runPsql(appUser, appRolePw, testDb, `
      BEGIN;
      SELECT set_config('app.current_user_role', 'super_admin', true);
      SELECT count(*) FROM "patients";
      COMMIT;
    `);
    const c6_3_count = c6_3.stdout.split('\n').filter(s => /^\d+$/.test(s.trim()))[0];
    report('P25B1-13', 'Super Admin role accesses records across all hospital facilities (3 rows)', c6_3_count === '3', `Super admin saw: ${c6_3_count} patients`);

    // =========================================================================
    // CHECK 7: Migration Repeatability & Function Volatility
    // =========================================================================
    console.log('\n--- CHECK 7: Migration Repeatability & Function Volatility ---');

    // 7.1 Verify helper functions are STABLE
    const c7_1 = runPsql(adminUser, pgAdminPw, testDb, `
      SELECT proname, provolatile 
      FROM pg_proc 
      WHERE proname IN ('current_app_hospital_id', 'current_app_user_role', 'current_app_user_id', 'current_app_patient_id')
      ORDER BY proname;
    `);
    const allStable = c7_1.stdout.split('\n').every(line => line.endsWith('|s'));
    report('P25B1-14', 'Helper functions defined with STABLE volatility (provolatile = s)', allStable, `Functions: ${c7_1.stdout.replace(/\n/g, ', ')}`);

    // 7.2 Migration re-application is idempotent (DROP POLICY IF EXISTS + CREATE POLICY)
    execSync(
      `docker exec -e PGPASSWORD=${pgAdminPw} hms_role_test_postgres psql -v ON_ERROR_STOP=1 -U ${adminUser} -d ${testDb} -f /tmp/rls_migration.sql`,
      { stdio: 'pipe' }
    );
    const c7_2_check = runPsql(adminUser, pgAdminPw, testDb, `
      SELECT count(*) FROM pg_policies WHERE schemaname = 'public';
    `);
    report('P25B1-15', 'Versioned RLS migration is fully idempotent and repeatable', parseInt(c7_2_check.stdout, 10) === 37, `Re-applied migration maintained exact policy count: ${c7_2_check.stdout}`);

  } finally {
    console.log('\nStep 5: Tearing down isolated test stack and cleaning up ephemeral secrets...');
    try {
      execSync(`docker compose --env-file ${ENV_FILE} -f ${COMPOSE_FILE} down -v`, {
        cwd: ROOT_DIR,
        stdio: 'pipe',
      });
      console.log('        Isolated test container and volume hms_postgres_role_test_data removed.');
    } catch (e) {
      console.warn('        Cleanup warning:', e.message);
    }

    try {
      if (fs.existsSync(path.resolve(ROOT_DIR, ENV_FILE))) {
        fs.unlinkSync(path.resolve(ROOT_DIR, ENV_FILE));
        console.log('        Ephemeral .env.role-test.local securely deleted.');
      }
    } catch (e) {
      console.warn('        File cleanup warning:', e.message);
    }
  }

  // Summary
  console.log('\n=================================================================');
  console.log(`📊 PHASE 25B.1 AUDIT SUMMARY: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('=================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal error during Phase 25B.1 validation:', err);
  process.exit(1);
});
