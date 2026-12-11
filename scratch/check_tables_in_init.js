const fs = require('fs');
const path = require('path');

const initSql = fs.readFileSync(
  path.join(__dirname, '../backend/prisma/migrations/0_init/migration.sql'),
  'utf8'
);

const target7 = [
  'medicine_categories',
  'suppliers',
  'medicine_batches',
  'stock_movements',
  'pharmacy_dispenses',
  'lab_categories',
  'lab_samples',
  'lab_result_items',
];

for (const t of target7) {
  console.log(t, 'in 0_init:', initSql.includes(`"${t}"`) || initSql.includes(`'${t}'`));
}

// Also let's check what tables ARE created in 0_init
const createTableRegex = /CREATE\s+TABLE\s+"([^"]+)"/g;
let m;
const tablesInInit = [];
while ((m = createTableRegex.exec(initSql)) !== null) {
  tablesInInit.push(m[1]);
}
console.log(`\nTotal tables created in 0_init: ${tablesInInit.length}`);
console.log('Tables in 0_init:', tablesInInit);

// Check which models in schema.prisma are NOT in 0_init!
const schema = fs.readFileSync(
  path.join(__dirname, '../backend/prisma/schema.prisma'),
  'utf8'
);
const modelRegex = /model\s+(\w+)\s+\{([\s\S]*?)\n\}/g;
const schemaTables = [];
while ((m = modelRegex.exec(schema)) !== null) {
  let tbl = m[1];
  const mapMatch = m[2].match(/@@map\("([^"]+)"\)/);
  if (mapMatch) tbl = mapMatch[1];
  schemaTables.push(tbl);
}

console.log(`\nTotal models in schema.prisma: ${schemaTables.length}`);
const missingIn0Init = schemaTables.filter((t) => !tablesInInit.includes(t));
console.log('Tables in schema.prisma but NOT in 0_init:', missingIn0Init);

