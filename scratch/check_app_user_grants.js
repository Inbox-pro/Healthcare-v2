const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});
const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

async function main() {
  try {
    const tableGrants = await prisma.$queryRaw`
      SELECT grantee, table_schema, table_name, privilege_type
      FROM information_schema.role_table_grants
      WHERE grantee IN ('app_user', 'hms_app')
      LIMIT 20;
    `;
    console.log('Grants to app_user / hms_app:');
    console.table(tableGrants);

    const schemaGrants = await prisma.$queryRaw`
      SELECT grantee, privilege_type
      FROM information_schema.schema_privileges
      WHERE grantee IN ('app_user', 'hms_app') AND schema_name = 'public';
    `;
    console.log('\nSchema grants on public:');
    console.table(schemaGrants);

  } catch (err) {
    console.error('Inspection error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();

