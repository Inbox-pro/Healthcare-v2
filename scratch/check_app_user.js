const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prisma = new PrismaClient();

async function checkAppUser() {
  const roles = await prisma.$queryRawUnsafe(`
    SELECT rolname, rolsuper, rolcanlogin, rolbypassrls, rolinherit
    FROM pg_roles
    WHERE rolname IN ('app_user', 'hms_app', 'postgres');
  `);
  console.log('App roles:', roles);

  // Check grants on public schema tables for app_user
  const grants = await prisma.$queryRawUnsafe(`
    SELECT grantee, table_name, privilege_type
    FROM information_schema.role_table_grants
    WHERE grantee IN ('app_user', 'hms_app')
    LIMIT 20;
  `);
  console.log('Grants on tables for app roles:', grants);

  await prisma.$disconnect();
}

checkAppUser().catch(console.error);

