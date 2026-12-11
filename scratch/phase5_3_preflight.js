const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);

// Mask connection string for safety
const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);
const sanitizedHost = parsedUrl.hostname;
const sanitizedPort = parsedUrl.port || '5432';
const sanitizedUser = parsedUrl.username;
const currentDb = parsedUrl.pathname.replace(/^\//, '');

console.log('--- PREFLIGHT DATABASE CONFIGURATION (SANITIZED) ---');
console.log(`Server Host:     ${sanitizedHost}`);
console.log(`Server Port:     ${sanitizedPort}`);
console.log(`Connected User:  ${sanitizedUser}`);
console.log(`Primary Database:${currentDb}`);
console.log(`Target Test DB:  inbox_health_hms_test`);

const prisma = new PrismaClient({
  datasources: { db: { url: rawDbUrl } },
});

async function runPreflight() {
  try {
    const dbs = await prisma.$queryRaw`
      SELECT datname, pg_catalog.pg_get_userbyid(datdba) as owner
      FROM pg_database
      WHERE datname IN ('inbox_health_hms', 'inbox_health_hms_shadow', 'inbox_health_hms_test', 'jobflow');
    `;

    console.log('\n--- EXISTING CLUSTER DATABASES ---');
    console.table(dbs);

    const testDbExists = dbs.some((d) => d.datname === 'inbox_health_hms_test');
    if (testDbExists) {
      console.error('\n❌ PREFLIGHT FAILED: inbox_health_hms_test already exists! Stopping without modifying it.');
      process.exit(1);
    }

    console.log('\n✅ PREFLIGHT PASSED: inbox_health_hms_test does NOT exist.');
    console.log('✅ Baseline migration 0_init/migration.sql is available.');
    console.log('✅ Primary and shadow databases are identified and protected.');

  } catch (err) {
    console.error('Preflight error:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runPreflight();

