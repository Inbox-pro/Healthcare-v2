const path = require('path');
const dotenv = require('../backend/node_modules/dotenv');
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') });

const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('--- PostgreSQL Inspection ---');
  const versionResult = await prisma.$queryRawUnsafe('SELECT version();');
  console.log('Version:', versionResult[0].version);

  const currentDb = await prisma.$queryRawUnsafe('SELECT current_database();');
  console.log('Current Database:', currentDb[0].current_database);

  const databases = await prisma.$queryRawUnsafe('SELECT datname, pg_size_pretty(pg_database_size(datname)) as size FROM pg_database WHERE datistemplate = false ORDER BY datname;');
  console.log('Databases:', databases);

  const extensions = await prisma.$queryRawUnsafe('SELECT extname, extversion FROM pg_extension ORDER BY extname;');
  console.log('Extensions:', extensions);

  const tables = await prisma.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;");
  console.log('Table count in public schema:', tables.length);

  const migrations = await prisma.$queryRawUnsafe('SELECT id, migration_name, finished_at, applied_steps_count FROM _prisma_migrations ORDER BY finished_at;');
  console.log('Prisma migrations applied:', migrations);

  await prisma.$disconnect();
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
