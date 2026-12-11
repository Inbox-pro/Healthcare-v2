const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);
parsedUrl.pathname = '/inbox_health_hms_test';
const testDbUrl = parsedUrl.toString();

const prismaTest = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

async function checkTruncate() {
  await prismaTest.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
    try {
      await tx.$executeRawUnsafe('TRUNCATE TABLE users;');
      console.log('TRUNCATE succeeded unexpectedly!');
    } catch (err) {
      console.log('TRUNCATE threw error as expected:');
      console.log('Code:', err.code, 'Meta:', err.meta, 'Message:', err.message);
    }
  });
  await prismaTest.$disconnect();
}

checkTruncate();

