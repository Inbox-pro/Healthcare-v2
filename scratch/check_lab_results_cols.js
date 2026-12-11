const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);

const rawDbUrl = process.env.DATABASE_URL.replace('/inbox_health_hms', '/inbox_health_hms_test');
const prisma = new PrismaClient({ datasources: { db: { url: rawDbUrl } } });

async function main() {
  const cols = await prisma.$queryRaw`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns 
    WHERE table_name = 'lab_results'
    ORDER BY ordinal_position;
  `;
  console.log('Columns in lab_results:');
  console.table(cols);
  await prisma.$disconnect();
}

main();

