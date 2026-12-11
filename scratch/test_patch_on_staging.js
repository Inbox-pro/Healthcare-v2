const { spawnSync } = require('child_process');
const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedTestUrl = new URL(rawDbUrl);
parsedTestUrl.pathname = '/inbox_health_hms_test';

const host = parsedTestUrl.hostname || 'localhost';
const port = parsedTestUrl.port || '5432';
const user = parsedTestUrl.username || 'postgres';
const password = parsedTestUrl.password || '';

const prismaTest = new PrismaClient({ datasources: { db: { url: parsedTestUrl.toString() } } });

async function testProductionPatchOnStaging() {
  console.log('Testing production_ready_rls_patch.sql on inbox_health_hms_test via psql...');

  const sqlFilePath = path.join(__dirname, 'production_ready_rls_patch.sql');

  const result = spawnSync(
    'psql',
    [
      '-h', host,
      '-p', port,
      '-U', user,
      '-d', 'inbox_health_hms_test',
      '-v', 'ON_ERROR_STOP=1',
      '-f', sqlFilePath,
    ],
    {
      env: { ...process.env, PGPASSWORD: password },
      encoding: 'utf8',
    }
  );

  if (result.status !== 0) {
    console.error('psql error output:', result.stderr || result.stdout);
    throw new Error(`psql failed with exit code ${result.status}`);
  }

  console.log('psql executed successfully! Output preview:');
  console.log(result.stdout.slice(0, 300) + '...');

  const policies = await prismaTest.$queryRaw`
    SELECT count(*)::int as count FROM pg_policies WHERE schemaname = 'public';
  `;
  console.log('Verified active policies count on staging:', policies[0].count);

  await prismaTest.$disconnect();
}

testProductionPatchOnStaging().catch(err => {
  console.error('Patch execution failed:', err);
  process.exit(1);
});

