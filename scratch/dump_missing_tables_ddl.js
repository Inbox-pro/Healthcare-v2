const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);
const host = parsedUrl.hostname;
const port = parsedUrl.port || '5432';
const user = parsedUrl.username;
const password = decodeURIComponent(parsedUrl.password);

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

console.log('Dumping schema-only DDL for the 9 additional tables from inbox_health_hms...');

const args = [
  '-h', host,
  '-p', port,
  '-U', user,
  '-d', 'inbox_health_hms',
  '--schema-only',
  '--no-owner',
  '--no-privileges',
];

for (const t of target9) {
  args.push('-t', `public.${t}`);
}

const dumpResult = spawnSync('pg_dump', args, {
  env: { ...process.env, PGPASSWORD: password },
  encoding: 'utf8',
});

if (dumpResult.status !== 0) {
  console.error('pg_dump error:', dumpResult.stderr);
  process.exit(1);
}

const outPath = path.join(__dirname, 'missing_tables_ddl.sql');
fs.writeFileSync(outPath, dumpResult.stdout, 'utf8');
console.log(`✅ Schema dumped to ${outPath} (${dumpResult.stdout.length} bytes).`);

