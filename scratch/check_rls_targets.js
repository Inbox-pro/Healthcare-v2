const path = require('path');
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const prisma = new PrismaClient();

async function main() {
  // Query all tables in public schema
  const tables = await prisma.$queryRawUnsafe(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      AND table_name NOT LIKE '_prisma%'
    ORDER BY table_name;
  `);

  console.log(`Found ${tables.length} tables in PostgreSQL database.`);

  const tablesWithHospitalId = [];
  const tablesWithPatientId = [];
  const otherTables = [];

  for (const { table_name } of tables) {
    const cols = await prisma.$queryRawUnsafe(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = $1;
    `, table_name);

    const colNames = cols.map(c => c.column_name);
    const hasHospitalId = colNames.includes('hospitalId');
    const hasPatientId = colNames.includes('patientId');

    if (hasHospitalId) {
      tablesWithHospitalId.push({ table_name, hasPatientId });
    } else {
      otherTables.push({ table_name, colNames });
    }
  }

  console.log('\n--- TABLES WITH DIRECT hospitalId (' + tablesWithHospitalId.length + ') ---');
  tablesWithHospitalId.forEach(t => {
    console.log(`- ${t.table_name} (hasPatientId: ${t.hasPatientId})`);
  });

  console.log('\n--- TABLES WITHOUT hospitalId (' + otherTables.length + ') ---');
  otherTables.forEach(t => {
    console.log(`- ${t.table_name}: [${t.colNames.join(', ')}]`);
  });

  await prisma.$disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
