const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);

// Absolute safety check: ensure target is strictly inbox_health_hms_test
if (parsedUrl.pathname !== '/inbox_health_hms_test') {
  parsedUrl.pathname = '/inbox_health_hms_test';
}

const testDbUrl = parsedUrl.toString();
console.log('Connecting to target test database:', parsedUrl.pathname);

const prismaTest = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

async function applyTestDbGrants() {
  const currentDb = await prismaTest.$queryRaw`SELECT current_database();`;
  console.log('Verified connected database:', currentDb[0].current_database);
  if (currentDb[0].current_database !== 'inbox_health_hms_test') {
    throw new Error('ABORT: Connected database is NOT inbox_health_hms_test!');
  }

  // Grant schema usage and DML permissions on public schema to app_user in inbox_health_hms_test
  await prismaTest.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO app_user;`);
  await prismaTest.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;`);
  await prismaTest.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;`);
  await prismaTest.$executeRawUnsafe(`GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO app_user;`);
  await prismaTest.$executeRawUnsafe(`GRANT app_user TO postgres;`);

  console.log('Successfully granted least-privilege DML permissions to app_user on inbox_health_hms_test.');
  await prismaTest.$disconnect();
}

applyTestDbGrants().catch(err => {
  console.error('Failed to apply test DB grants:', err);
  process.exit(1);
});

