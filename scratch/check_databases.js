const path = require('path');
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const prisma = new PrismaClient();

async function main() {
  const dbs = await prisma.$queryRawUnsafe(`
    SELECT datname, pg_get_userbyid(datdba) as owner 
    FROM pg_database 
    WHERE datistemplate = false;
  `);
  console.log('Databases:', dbs);
  console.log('Current DB URL:', process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/:[^:@]+@/, ':***@') : 'none');
  console.log('Shadow DB URL:', process.env.SHADOW_DATABASE_URL ? process.env.SHADOW_DATABASE_URL.replace(/:[^:@]+@/, ':***@') : 'none');
  console.log('Test DB URL:', process.env.TEST_DATABASE_URL ? process.env.TEST_DATABASE_URL.replace(/:[^:@]+@/, ':***@') : 'none');
  await prisma.$disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

