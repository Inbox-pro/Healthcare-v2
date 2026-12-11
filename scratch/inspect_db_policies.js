const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prisma = new PrismaClient();

async function inspectPolicies() {
  console.log('--- Current Existing Policies in pg_policies ---');
  const policies = await prisma.$queryRawUnsafe(`
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
    ORDER BY tablename, policyname;
  `);
  console.log(JSON.stringify(policies, null, 2));

  await prisma.$disconnect();
}

inspectPolicies().catch(err => {
  console.error(err);
  process.exit(1);
});

