const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);

const rawDbUrl = process.env.DATABASE_URL || '';
const prisma = new PrismaClient({
  datasources: { db: { url: rawDbUrl } },
});

async function createDatabase() {
  try {
    console.log('Attempting to execute: CREATE DATABASE inbox_health_hms_test OWNER postgres;');

    // In PostgreSQL, CREATE DATABASE cannot run inside a transaction block.
    // Prisma $executeRawUnsafe executes a single raw query.
    await prisma.$executeRawUnsafe(`CREATE DATABASE inbox_health_hms_test OWNER postgres;`);
    console.log('CREATE DATABASE command executed successfully via Prisma.');
  } catch (err) {
    console.log(`Prisma $executeRawUnsafe result: ${err.message}`);
    // If Prisma cannot run CREATE DATABASE because of transaction semantics, use child_process with psql
    if (err.message.includes('CREATE DATABASE cannot run inside a transaction block') || err.message.includes('prepared statement')) {
      console.log('Falling back to psql CLI execution...');
      const { spawnSync } = require('child_process');
      const parsedUrl = new URL(rawDbUrl);
      const host = parsedUrl.hostname;
      const port = parsedUrl.port || '5432';
      const user = parsedUrl.username;
      const password = decodeURIComponent(parsedUrl.password);

      const psqlResult = spawnSync(
        'psql',
        [
          '-h', host,
          '-p', port,
          '-U', user,
          '-d', 'postgres',
          '-c', 'CREATE DATABASE inbox_health_hms_test OWNER postgres;',
        ],
        {
          env: { ...process.env, PGPASSWORD: password },
          encoding: 'utf8',
        }
      );

      console.log('psql exit code:', psqlResult.status);
      console.log('psql stdout:', psqlResult.stdout?.trim());
      if (psqlResult.stderr) console.log('psql stderr:', psqlResult.stderr?.trim());
      if (psqlResult.status !== 0) {
        throw new Error(`psql failed: ${psqlResult.stderr || psqlResult.stdout}`);
      }
    } else {
      throw err;
    }
  }

  // Verification
  const verification = await prisma.$queryRaw`
    SELECT datname, pg_catalog.pg_get_userbyid(datdba) as owner
    FROM pg_database
    WHERE datname = 'inbox_health_hms_test';
  `;

  console.log('\n--- VERIFICATION RESULT ---');
  console.table(verification);

  if (verification.length === 1 && verification[0].datname === 'inbox_health_hms_test') {
    console.log(`✅ SUCCESS: inbox_health_hms_test successfully created with owner '${verification[0].owner}'.`);
  } else {
    console.error('❌ FAILED: inbox_health_hms_test was not found after creation attempt.');
    process.exit(1);
  }

  await prisma.$disconnect();
}

createDatabase().catch((err) => {
  console.error('Database creation error:', err.message);
  process.exit(1);
});

