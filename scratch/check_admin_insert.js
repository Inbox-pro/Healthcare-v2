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

async function testAdminInsert() {
  await prismaTest.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
    try {
      await tx.$executeRawUnsafe(`
        INSERT INTO users (id, name, email, "passwordHash", role, status, "isActive", "createdAt", "updatedAt")
        VALUES ('test_admin_probe', 'Rogue Admin', 'rogue_admin@example.com', 'hash', 'hospital_admin', 'Active', true, NOW(), NOW());
      `);
      console.log('Admin insert SUCCEEDED unexpectedly!');
    } catch (err) {
      console.log('Admin insert THREW ERROR:');
      console.log('Code:', err.code, 'Meta:', err.meta, 'Message:', err.message);
    }
  });
  await prismaTest.$disconnect();
}

testAdminInsert();

