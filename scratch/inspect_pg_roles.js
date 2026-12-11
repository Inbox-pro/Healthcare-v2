const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prisma = new PrismaClient();

async function inspectRoles() {
  const rows = await prisma.$queryRaw`
    SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls
    FROM pg_roles
    ORDER BY rolname;
  `;
  console.log('=== POSTGRESQL ROLES ===');
  console.table(rows);
  await prisma.$disconnect();
}

inspectRoles().catch(err => {
  console.error('Role inspection failed:', err.message);
  process.exit(1);
});

