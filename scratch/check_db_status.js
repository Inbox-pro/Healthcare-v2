const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(
  __dirname,
  '../backend/node_modules/@prisma/client',
));

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

async function main() {
  try {
    const dbs = await prisma.$queryRaw`SELECT datname FROM pg_database WHERE datname LIKE 'inbox_health_hms%';`;
    console.log('PostgreSQL Databases Found:', dbs);

    const currentUser = await prisma.$queryRaw`SELECT current_user, session_user, current_database();`;
    console.log('PostgreSQL Connection Context:', currentUser);

    const isSuperuser = await prisma.$queryRaw`SELECT rolname, rolsuper, rolcanlogin FROM pg_roles WHERE rolname = current_user;`;
    console.log('PostgreSQL Role Properties:', isSuperuser);

    const tableCounts = await prisma.$queryRaw`
      SELECT 
        (SELECT count(*) FROM users) as users_count,
        (SELECT count(*) FROM auth_sessions) as sessions_count,
        (SELECT count(*) FROM password_reset_tokens) as reset_tokens_count,
        (SELECT count(*) FROM audit_logs) as audit_logs_count,
        (SELECT count(*) FROM hospitals) as hospitals_count,
        (SELECT count(*) FROM patients) as patients_count,
        (SELECT count(*) FROM doctors) as doctors_count;
    `;
    console.log('Authoritative Primary Table Counts:', tableCounts);

    const migrationStatus = await prisma.$queryRaw`
      SELECT migration_name, finished_at, rolled_back_at 
      FROM _prisma_migrations 
      ORDER BY finished_at DESC;
    `;
    console.log('Applied Migrations:', migrationStatus);

  } catch (err) {
    console.error('Audit Error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();

