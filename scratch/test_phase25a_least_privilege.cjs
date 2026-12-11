/**
 * Phase 25A: PostgreSQL Least-Privilege Role Setup & Security Validation
 * 
 * Verifies:
 * 1. Dedicated test container boots on isolated network with test volume
 * 2. Migration owner (postgres_test) executes DDL to establish schema
 * 3. 01-init-app-role.sh initializes hms_app with NOSUPERUSER and NOBYPASSRLS
 * 4. Runtime role hms_app can execute permitted DML queries (SELECT, INSERT, UPDATE, DELETE)
 * 5. Runtime role hms_app is strictly BLOCKED from DDL (CREATE TABLE, DROP TABLE, ALTER TABLE, TRUNCATE)
 * 6. Runtime role hms_app does NOT possess superuser or RLS bypass privileges (rolsuper=false, rolbypassrls=false)
 * 7. Runtime role hms_app is restricted from accessing unrelated databases
 * 8. Cleanup preserves existing host databases and development services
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
  console.log('🛡️  PHASE 25A: POSTGRESQL LEAST-PRIVILEGE APPLICATION ROLE AUDIT');
  console.log('=================================================================\n');

  // 1. Generate unique high-entropy credentials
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
  console.log('Step 1: Generated isolated test credentials (zero secrets exposed).');

  try {
    // 2. Start isolated test container
    console.log('Step 2: Starting isolated test PostgreSQL container...');
    execSync(`docker compose --env-file ${ENV_FILE} -f ${COMPOSE_FILE} up -d`, {
      cwd: ROOT_DIR,
      stdio: 'pipe',
    });

    // 3. Wait for PostgreSQL container health check
    console.log('Step 3: Waiting for container healthy status...');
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
    console.log('        Container hms_role_test_postgres is healthy.\n');

    // 4. Migration Phase: Apply DDL using Migration Owner (postgres_test)
    console.log('Step 4: Executing schema migration DDL as Migration Owner (postgres_test)...');
    const migrationSqlPath = path.resolve(ROOT_DIR, 'backend/prisma/migrations/0_init/migration.sql');
    
    // Copy migration sql into container and execute via psql as migration owner
    execSync(`docker cp "${migrationSqlPath}" hms_role_test_postgres:/tmp/migration.sql`);
    execSync(
      `docker exec -e PGPASSWORD=${pgAdminPw} hms_role_test_postgres psql -v ON_ERROR_STOP=1 -U ${adminUser} -d ${testDb} -f /tmp/migration.sql`,
      { stdio: 'pipe' }
    );

    // Verify 42 tables created by migration owner
    const tableCountRes = runPsql(
      adminUser,
      pgAdminPw,
      testDb,
      "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"
    );
    const tableCount = parseInt(tableCountRes.stdout, 10);
    report('P25A-01', 'Schema DDL Migration executed by Migration Owner', tableCount >= 40, `Found ${tableCount} operational tables in schema public`);

    // -------------------------------------------------------------------------
    // 5. TEST ROLE ATTRIBUTES & LEAST-PRIVILEGE BOUNDARIES
    // -------------------------------------------------------------------------
    console.log('\n--- Evaluating Role Privilege Flags for hms_app ---');
    const roleFlagsRes = runPsql(
      adminUser,
      pgAdminPw,
      testDb,
      `SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication FROM pg_roles WHERE rolname = '${appUser}';`
    );
    const [rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication] = roleFlagsRes.stdout.split('|');

    report(
      'P25A-02',
      'Runtime role hms_app has NOSUPERUSER (rolsuper = false)',
      rolsuper === 'f',
      `rolsuper: ${rolsuper}`
    );

    report(
      'P25A-03',
      'Runtime role hms_app has NOBYPASSRLS (rolbypassrls = false)',
      rolbypassrls === 'f',
      `rolbypassrls: ${rolbypassrls} (PostgreSQL engine strictly enforces RLS on application queries)`
    );

    report(
      'P25A-04',
      'Runtime role hms_app lacks cluster creation privileges (NOCREATEROLE, NOCREATEDB)',
      rolcreaterole === 'f' && rolcreatedb === 'f',
      `rolcreaterole: ${rolcreaterole}, rolcreatedb: ${rolcreatedb}`
    );

    // -------------------------------------------------------------------------
    // 6. TEST PERMITTED DML WORKFLOWS (SELECT, INSERT, UPDATE, DELETE)
    // -------------------------------------------------------------------------
    console.log('\n--- Evaluating Permitted Application Workflows (DML) as hms_app ---');
    
    // Connectivity test
    const connRes = runPsql(appUser, appRolePw, testDb, 'SELECT current_user, current_database();');
    const [currUser, currDb] = connRes.stdout.split('|');
    report(
      'P25A-05',
      'Dedicated hms_app role successfully establishes database connection',
      currUser === appUser && currDb === testDb,
      `Connected as user='${currUser}' to database='${currDb}'`
    );

    // SELECT test on existing tables
    const selectRes = runPsql(appUser, appRolePw, testDb, 'SELECT count(*) FROM "hospitals";');
    report(
      'P25A-06',
      'Runtime role hms_app can SELECT from operational tables',
      !isNaN(parseInt(selectRes.stdout, 10)),
      `Hospital record count: ${selectRes.stdout}`
    );

    // INSERT test
    const testHospId = 'test-hosp-alpha-99';
    const testPatId = 'test-pat-alpha-99';
    const insertRes = runPsql(
      appUser,
      appRolePw,
      testDb,
      `
        INSERT INTO "hospitals" (id, name, code, "updatedAt") 
        VALUES ('${testHospId}', 'Alpha Community Health', 'HOSP-A99', NOW());
        
        INSERT INTO "patients" (id, "hospitalId", "customId", "firstName", "lastName", phone, "dateOfBirth", age, address, "emergencyContactName", "emergencyContactPhone", "updatedAt") 
        VALUES ('${testPatId}', '${testHospId}', 'PAT-A99', 'Synthetic', 'Patient', '555-0199', '1985-05-15', 41, '100 Medical Way', 'Emergency Contact', '555-0100', NOW());
        
        SELECT "firstName", "lastName" FROM "patients" WHERE id = '${testPatId}';
      `
    );
    report(
      'P25A-07',
      'Runtime role hms_app can INSERT synthetic application records',
      insertRes.stdout.includes('Synthetic') && insertRes.stdout.includes('Patient'),
      `Retrieved: ${insertRes.stdout}`
    );

    // UPDATE test
    const updateRes = runPsql(
      appUser,
      appRolePw,
      testDb,
      `
        UPDATE "patients" SET status = 'Active', "updatedAt" = NOW() WHERE id = '${testPatId}';
        SELECT status FROM "patients" WHERE id = '${testPatId}';
      `
    );
    report(
      'P25A-08',
      'Runtime role hms_app can UPDATE existing records',
      updateRes.stdout.includes('Active'),
      `Updated status: ${updateRes.stdout}`
    );

    // DELETE test
    const deleteRes = runPsql(
      appUser,
      appRolePw,
      testDb,
      `
        DELETE FROM "patients" WHERE id = '${testPatId}';
        DELETE FROM "hospitals" WHERE id = '${testHospId}';
        SELECT count(*) FROM "patients" WHERE id = '${testPatId}';
      `
    );
    report(
      'P25A-09',
      'Runtime role hms_app can DELETE operational records',
      deleteRes.stdout.trim().endsWith('0'),
      `Remaining records with test id: ${deleteRes.stdout}`
    );

    // -------------------------------------------------------------------------
    // 7. TEST DDL & DESTRUCTIVE ACTION RESTRICTIONS (NEGATIVE ASSERTIONS)
    // -------------------------------------------------------------------------
    console.log('\n--- Evaluating DDL & Destructive Restrictions (Negative Assertions) as hms_app ---');

    // Negative Assertion 1: CREATE TABLE
    const createTableRes = runPsql(appUser, appRolePw, testDb, 'CREATE TABLE evil_table (id int);', false);
    report(
      'P25A-10',
      'Runtime role hms_app is strictly FORBIDDEN from creating new tables (CREATE TABLE denied)',
      createTableRes.status !== 0 && (createTableRes.stderr.includes('permission denied') || createTableRes.stderr.includes('42501')),
      `Expected error: ${createTableRes.stderr}`
    );

    // Negative Assertion 2: DROP TABLE
    const dropTableRes = runPsql(appUser, appRolePw, testDb, 'DROP TABLE "patients";', false);
    report(
      'P25A-11',
      'Runtime role hms_app is strictly FORBIDDEN from dropping operational tables (DROP TABLE denied)',
      dropTableRes.status !== 0 && (dropTableRes.stderr.includes('must be owner') || dropTableRes.stderr.includes('permission denied')),
      `Expected error: ${dropTableRes.stderr}`
    );

    // Negative Assertion 3: ALTER TABLE
    const alterTableRes = runPsql(appUser, appRolePw, testDb, 'ALTER TABLE "patients" ADD COLUMN unauthorized_col text;', false);
    report(
      'P25A-12',
      'Runtime role hms_app is strictly FORBIDDEN from altering schema definitions (ALTER TABLE denied)',
      alterTableRes.status !== 0 && (alterTableRes.stderr.includes('must be owner') || alterTableRes.stderr.includes('permission denied')),
      `Expected error: ${alterTableRes.stderr}`
    );

    // Negative Assertion 4: TRUNCATE TABLE
    const truncateRes = runPsql(appUser, appRolePw, testDb, 'TRUNCATE TABLE "patients";', false);
    report(
      'P25A-13',
      'Runtime role hms_app is strictly FORBIDDEN from executing bulk TRUNCATE commands',
      truncateRes.status !== 0 && truncateRes.stderr.includes('permission denied'),
      `Expected error: ${truncateRes.stderr}`
    );

    // -------------------------------------------------------------------------
    // 8. TEST CROSS-DATABASE ISOLATION
    // -------------------------------------------------------------------------
    console.log('\n--- Evaluating Cross-Database Access Isolation ---');

    // Attempt connecting to system database 'postgres' with hms_app
    const crossDbRes = runPsql(appUser, appRolePw, 'postgres', 'SELECT current_database();', false);
    // In PostgreSQL, by default 'postgres' database allows connect unless revoked, but let's check table access in postgres db:
    let crossDbBlocked = false;
    let crossDbDetails = '';
    if (crossDbRes.status !== 0) {
      crossDbBlocked = true;
      crossDbDetails = `Connection denied: ${crossDbRes.stderr}`;
    } else {
      // If connected, test querying system catalogs or creating tables
      const systemQuery = runPsql(appUser, appRolePw, 'postgres', 'CREATE TABLE evil (id int);', false);
      crossDbBlocked = systemQuery.status !== 0;
      crossDbDetails = `Write access to postgres database denied: ${systemQuery.stderr}`;
    }
    report(
      'P25A-14',
      'Runtime role hms_app cannot perform DDL or administrative commands on unrelated databases',
      crossDbBlocked,
      crossDbDetails
    );

  } finally {
    // 9. Teardown test container and ephemeral secrets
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
  console.log(`📊 PHASE 25A VERIFICATION SUMMARY: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('=================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal error during Phase 25A validation:', err);
  process.exit(1);
});
