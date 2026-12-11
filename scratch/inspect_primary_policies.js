const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prismaPrimary = new PrismaClient();

async function inspectPrimaryPolicies() {
  const policies = await prismaPrimary.$queryRaw`
    SELECT tablename, policyname, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
    ORDER BY tablename, policyname;
  `;
  console.log('=== PRIMARY DATABASE (inbox_health_hms) EXISTING POLICIES ===');
  for (const p of policies) {
    console.log(`Table: ${p.tablename} | Policy: ${p.policyname} | Cmd: ${p.cmd}`);
    console.log(`  QUAL:       ${p.qual}`);
    console.log(`  WITH CHECK: ${p.with_check}`);
  }
  await prismaPrimary.$disconnect();
}

inspectPrimaryPolicies().catch(console.error);

