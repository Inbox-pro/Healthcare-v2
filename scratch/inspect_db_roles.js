const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prisma = new PrismaClient();

async function inspect() {
  console.log('--- PostgreSQL Roles & RLS Attributes ---');
  const roles = await prisma.$queryRawUnsafe(`
    SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls
    FROM pg_roles
    ORDER BY rolname;
  `);
  console.log(JSON.stringify(roles, null, 2));

  console.log('\n--- Current Connection Role & Database ---');
  const current = await prisma.$queryRawUnsafe(`
    SELECT current_user, session_user, current_database(), current_schema();
  `);
  console.log(JSON.stringify(current, null, 2));

  console.log('\n--- Table Ownership in public Schema ---');
  const tables = await prisma.$queryRawUnsafe(`
    SELECT table_name, table_type
    FROM information_schema.tables
    WHERE table_schema = 'public'
    LIMIT 10;
  `);
  console.log(JSON.stringify(tables, null, 2));

  console.log('\n--- Current RLS Status on Tables ---');
  const rlsStatus = await prisma.$queryRawUnsafe(`
    SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname;
  `);
  console.log(JSON.stringify(rlsStatus, null, 2));

  await prisma.$disconnect();
}

inspect().catch(err => {
  console.error(err);
  process.exit(1);
});

