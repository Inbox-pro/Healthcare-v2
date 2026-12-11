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
    const roles = await prisma.$queryRaw`
      SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls
      FROM pg_roles
      ORDER BY rolname;
    `;
    console.log('PostgreSQL Roles in cluster:');
    console.table(roles);

    const dbOwner = await prisma.$queryRaw`
      SELECT d.datname, pg_catalog.pg_get_userbyid(d.datdba) as owner
      FROM pg_database d
      WHERE d.datname LIKE 'inbox_health_hms%';
    `;
    console.log('\nDatabase Ownership:');
    console.table(dbOwner);

    const schemaOwner = await prisma.$queryRaw`
      SELECT schema_name, schema_owner
      FROM information_schema.schemata
      WHERE schema_name = 'public';
    `;
    console.log('\nPublic Schema Owner:');
    console.table(schemaOwner);

    const sequences = await prisma.$queryRaw`
      SELECT sequence_schema, sequence_name
      FROM information_schema.sequences
      WHERE sequence_schema = 'public';
    `;
    console.log(`\nSequences in public schema (${sequences.length}):`);
    console.table(sequences);

  } catch (err) {
    console.error('Inspection error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();

