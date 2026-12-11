const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const dotenv = require('../backend/node_modules/dotenv');

// Load environment safely
const envPath = path.resolve(__dirname, '../backend/.env');
const env = dotenv.parse(fs.readFileSync(envPath));

const dbUrl = new URL(env.DATABASE_URL);
const host = dbUrl.hostname || '127.0.0.1';
const port = dbUrl.port || '5432';
const username = dbUrl.username || 'postgres';
const password = dbUrl.password || '';
const dbName = dbUrl.pathname.replace(/^\//, '') || 'inbox_health_hms';

console.log('--- PostgreSQL Backup Test ---');
console.log(`Host: ${host}, Port: ${port}, Database: ${dbName}, User: ${username}`);

const backupDir = path.resolve(__dirname, 'backups');
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupFile = path.join(backupDir, `inbox_health_hms_${timestamp}.dump`);

console.log(`Destination: ${backupFile}`);

const pgDumpExe = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';

const res = spawnSync(
  pgDumpExe,
  [
    `--host=${host}`,
    `--port=${port}`,
    `--username=${username}`,
    `--dbname=${dbName}`,
    '--format=custom',
    '--verbose',
    `--file=${backupFile}`,
  ],
  {
    env: {
      ...process.env,
      PGPASSWORD: password,
    },
    timeout: 30000,
  }
);

if (res.error) {
  console.error('Execution error:', res.error.message);
  process.exit(1);
}

if (res.status !== 0) {
  console.error('pg_dump failed with exit code:', res.status);
  console.error('stderr:', res.stderr.toString());
  process.exit(1);
}

const stats = fs.statSync(backupFile);
console.log(`✅ pg_dump succeeded!`);
console.log(`File Size: ${(stats.size / 1024).toFixed(2)} KB (${stats.size} bytes)`);
console.log(`Created At: ${stats.birthtime.toISOString()}`);

// Verify integrity using pg_restore --list
const pgRestoreExe = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';
const listRes = spawnSync(pgRestoreExe, ['--list', backupFile], { timeout: 10000 });

if (listRes.status === 0) {
  const lineCount = listRes.stdout.toString().split('\n').filter(Boolean).length;
  console.log(`✅ Backup archive integrity verified! TOC entries count: ${lineCount}`);
} else {
  console.error('pg_restore --list failed:', listRes.stderr.toString());
  process.exit(1);
}

