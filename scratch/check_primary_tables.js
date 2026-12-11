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
  const primaryTables = await prisma.$queryRaw`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `;

  console.log(`Total tables in primary DB inbox_health_hms: ${primaryTables.length}`);
  const names = primaryTables.map((t) => t.table_name);

  const target9 = [
    'password_reset_tokens',
    'medicine_categories',
    'suppliers',
    'medicine_batches',
    'stock_movements',
    'pharmacy_dispenses',
    'lab_categories',
    'lab_samples',
    'lab_result_items',
  ];

  for (const t of target9) {
    console.log(`Table '${t}' in primary DB:`, names.includes(t));
  }
  await prisma.$disconnect();
}

main();

