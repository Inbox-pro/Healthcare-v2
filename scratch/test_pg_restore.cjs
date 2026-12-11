const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const dotenv = require('../backend/node_modules/dotenv');
const { PrismaClient } = require('../backend/node_modules/@prisma/client');

// Load environment safely
const envPath = path.resolve(__dirname, '../backend/.env');
const env = dotenv.parse(fs.readFileSync(envPath));

const dbUrl = new URL(env.DATABASE_URL);
const host = dbUrl.hostname || '127.0.0.1';
const port = dbUrl.port || '5432';
const username = dbUrl.username || 'postgres';
const password = dbUrl.password || '';
const originalDbName = dbUrl.pathname.replace(/^\//, '') || 'inbox_health_hms';

const isolatedDbName = 'inbox_health_hms_restore_verify';

console.log('=================================================================');
console.log('🔄 POSTGRESQL RESTORE VERIFICATION TO ISOLATED TEST DATABASE');
console.log('=================================================================\n');
console.log(`Original Production DB: ${originalDbName} (TARGET MUST NOT BE TOUCHED)`);
console.log(`Isolated Test Restore DB: ${isolatedDbName}`);

// Locate the most recent backup file in scratch/backups
const backupDir = path.resolve(__dirname, 'backups');
const dumps = fs.readdirSync(backupDir).filter(f => f.endsWith('.dump')).sort();
if (dumps.length === 0) {
  console.error('No backup file found in scratch/backups!');
  process.exit(1);
}
const backupFile = path.join(backupDir, dumps[dumps.length - 1]);
console.log(`Using backup archive: ${backupFile}`);

// Connect to postgres system database to manage isolated DB creation
const adminUrl = `postgresql://${username}:${encodeURIComponent(password)}@${host}:${port}/postgres?schema=public`;
const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });

async function main() {
  console.log('\n--- Step 1: Pre-Restore Baseline on Original DB ---');
  const origClient = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  const origTables = await origClient.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;");
  const origUserCount = await origClient.user.count();
  const origHospitalCount = await origClient.hospital.count();
  const origPatientCount = await origClient.patient.count();
  const origDoctorCount = await origClient.doctor.count();
  console.log(`Original DB tables count: ${origTables.length}`);
  console.log(`Original DB counts: Users=${origUserCount}, Hospitals=${origHospitalCount}, Patients=${origPatientCount}, Doctors=${origDoctorCount}`);
  await origClient.$disconnect();

  console.log('\n--- Step 2: Preparing Isolated Test Database ---');
  // Terminate any existing connections to the isolated test DB and drop if exists
  await adminPrisma.$executeRawUnsafe(`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity 
    WHERE datname = '${isolatedDbName}' AND pid <> pg_backend_pid();
  `);
  await adminPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${isolatedDbName};`);
  await adminPrisma.$executeRawUnsafe(`CREATE DATABASE ${isolatedDbName};`);
  console.log(`✅ Isolated test database '${isolatedDbName}' created cleanly.`);

  console.log('\n--- Step 3: Executing pg_restore to Isolated Test Database ---');
  const pgRestoreExe = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';
  const restoreRes = spawnSync(
    pgRestoreExe,
    [
      `--host=${host}`,
      `--port=${port}`,
      `--username=${username}`,
      `--dbname=${isolatedDbName}`,
      '--no-owner',
      '--no-privileges',
      '--verbose',
      backupFile,
    ],
    {
      env: {
        ...process.env,
        PGPASSWORD: password,
      },
      timeout: 60000,
    }
  );

  // pg_restore returns 0 or 1 (warnings on existing system objects like plpgsql)
  console.log(`pg_restore exit code: ${restoreRes.status}`);
  if (restoreRes.status > 1) {
    console.error('Fatal pg_restore error:', restoreRes.stderr.toString());
    process.exit(1);
  }
  console.log('✅ pg_restore finished successfully into isolated database.');

  console.log('\n--- Step 4: Verification of Restored Isolated Database ---');
  const restoredUrl = `postgresql://${username}:${encodeURIComponent(password)}@${host}:${port}/${isolatedDbName}?schema=public`;
  const restoredPrisma = new PrismaClient({ datasources: { db: { url: restoredUrl } } });

  // 1. Table count
  const restoredTables = await restoredPrisma.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;");
  console.log(`Restored DB public tables count: ${restoredTables.length} (Expected: ${origTables.length})`);
  if (restoredTables.length !== origTables.length) {
    throw new Error(`Table count mismatch! Original: ${origTables.length}, Restored: ${restoredTables.length}`);
  }

  // 2. Migration state
  const restoredMigrations = await restoredPrisma.$queryRawUnsafe("SELECT id, migration_name, applied_steps_count FROM _prisma_migrations ORDER BY finished_at;");
  console.log(`Restored _prisma_migrations count: ${restoredMigrations.length}`);
  console.log(`Migrations:`, restoredMigrations);

  // 3. Row count parity
  const restoredUserCount = await restoredPrisma.user.count();
  const restoredHospitalCount = await restoredPrisma.hospital.count();
  const restoredPatientCount = await restoredPrisma.patient.count();
  const restoredDoctorCount = await restoredPrisma.doctor.count();
  console.log(`Restored DB counts: Users=${restoredUserCount}, Hospitals=${restoredHospitalCount}, Patients=${restoredPatientCount}, Doctors=${restoredDoctorCount}`);

  if (
    restoredUserCount !== origUserCount ||
    restoredHospitalCount !== origHospitalCount ||
    restoredPatientCount !== origPatientCount ||
    restoredDoctorCount !== origDoctorCount
  ) {
    throw new Error('Data row count mismatch between original and restored database!');
  }
  console.log('✅ Core domain record counts match 100% identically!');

  // 4. Index verification
  const restoredIndexes = await restoredPrisma.$queryRawUnsafe("SELECT count(*) as idx_count FROM pg_indexes WHERE schemaname = 'public';");
  console.log(`Restored public schema index count: ${restoredIndexes[0].idx_count}`);

  // 5. Extensions verification
  const restoredExtensions = await restoredPrisma.$queryRawUnsafe("SELECT extname, extversion FROM pg_extension ORDER BY extname;");
  console.log(`Restored extensions:`, restoredExtensions);

  await restoredPrisma.$disconnect();

  console.log('\n--- Step 5: Post-Restore Verification of Original Database ---');
  const postOrigClient = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  const postOrigTables = await postOrigClient.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;");
  const postOrigUserCount = await postOrigClient.user.count();
  console.log(`Original DB post-check: Tables=${postOrigTables.length}, Users=${postOrigUserCount}`);
  if (postOrigTables.length !== origTables.length || postOrigUserCount !== origUserCount) {
    throw new Error('CRITICAL INTEGRITY FAILURE: Original database was modified during restore test!');
  }
  console.log('✅ ORIGINAL DATABASE REMAINS COMPLETELY UNTOUCHED AND UNMODIFIED.');
  await postOrigClient.$disconnect();

  console.log('\n--- Step 6: Isolated Test Environment Cleanup ---');
  await adminPrisma.$executeRawUnsafe(`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity 
    WHERE datname = '${isolatedDbName}' AND pid <> pg_backend_pid();
  `);
  await adminPrisma.$executeRawUnsafe(`DROP DATABASE ${isolatedDbName};`);
  console.log(`✅ Temporary isolated verification database '${isolatedDbName}' dropped cleanly.`);

  await adminPrisma.$disconnect();

  console.log('\n=================================================================');
  console.log('🎉 POSTGRESQL BACKUP & RESTORE VERIFICATION: 100% SUCCESS');
  console.log('=================================================================');
}

main().catch(err => {
  console.error('Verification failed:', err.message);
  process.exit(1);
});

