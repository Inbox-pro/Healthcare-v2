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

async function testRoleSwitch() {
  console.log('Connecting to inbox_health_hms_test...');
  await prismaTest.$transaction(async (tx) => {
    const whoami1 = await tx.$queryRaw`SELECT CURRENT_USER, SESSION_USER;`;
    console.log('Initial user:', whoami1);

    await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
    const whoami2 = await tx.$queryRaw`SELECT CURRENT_USER, SESSION_USER;`;
    console.log('Switched user:', whoami2);

    const roleFlags = await tx.$queryRaw`
      SELECT rolname, rolsuper, rolbypassrls 
      FROM pg_roles 
      WHERE rolname = CURRENT_USER;
    `;
    console.log('Role flags for CURRENT_USER:', roleFlags);

    // Let's test RLS on users table without app.current_hospital_id set:
    const usersCountUnauth = await tx.$queryRaw`SELECT count(*)::int as count FROM users;`;
    console.log('Count of users when unauthenticated under app_user:', usersCountUnauth[0].count);

    // Now set hospital A context
    await tx.$executeRawUnsafe("SET LOCAL app.current_hospital_id = 'test-hosp-a';");
    await tx.$executeRawUnsafe("SET LOCAL app.current_user_role = 'doctor';");
    const usersCountHospA = await tx.$queryRaw`SELECT count(*)::int as count FROM users;`;
    console.log('Count of users with test-hosp-a context under app_user:', usersCountHospA[0].count);
  });

  await prismaTest.$disconnect();
}

testRoleSwitch().catch(err => {
  console.error('Error during role switch test:', err);
  process.exit(1);
});

