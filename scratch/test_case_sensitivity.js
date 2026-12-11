const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const prisma = new PrismaClient();

async function testCase() {
  const result = await prisma.$queryRawUnsafe(`
    SELECT ('super_admin' = 'SUPER_ADMIN') AS is_equal_case,
           (LOWER('SUPER_ADMIN') = LOWER('super_admin')) AS is_equal_lower;
  `);
  console.log('PostgreSQL string comparison:', result);
  await prisma.$disconnect();
}

testCase().catch(console.error);

