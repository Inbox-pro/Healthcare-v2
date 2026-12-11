const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedTestUrl = new URL(rawDbUrl);
parsedTestUrl.pathname = '/inbox_health_hms_test';

const prismaPrimary = new PrismaClient({ datasources: { db: { url: rawDbUrl } } });
const prismaTest = new PrismaClient({ datasources: { db: { url: parsedTestUrl.toString() } } });

async function compareSchemas() {
  console.log('Comparing inbox_health_hms (Primary) vs inbox_health_hms_test (Staging)...');

  // 1. Tables
  const primaryTables = await prismaPrimary.$queryRaw`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
  `;
  const testTables = await prismaTest.$queryRaw`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
  `;

  const primTableNames = primaryTables.map(t => t.tablename);
  const testTableNames = testTables.map(t => t.tablename);

  console.log(`\n1. TABLES:`);
  console.log(`   Primary count: ${primTableNames.length}`);
  console.log(`   Staging count: ${testTableNames.length}`);

  const missingInPrimary = testTableNames.filter(t => !primTableNames.includes(t));
  const missingInTest = primTableNames.filter(t => !testTableNames.includes(t));
  console.log(`   In Staging but not Primary: ${JSON.stringify(missingInPrimary)}`);
  console.log(`   In Primary but not Staging: ${JSON.stringify(missingInTest)}`);

  // 2. RLS State & Force RLS
  const primaryRls = await prismaPrimary.$queryRaw`
    SELECT c.relname as tablename, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname;
  `;
  const testRls = await prismaTest.$queryRaw`
    SELECT c.relname as tablename, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname;
  `;

  const primRlsEnabled = primaryRls.filter(r => r.rls_enabled);
  const testRlsEnabled = testRls.filter(r => r.rls_enabled);
  const primRlsForced = primaryRls.filter(r => r.rls_forced);
  const testRlsForced = testRls.filter(r => r.rls_forced);

  console.log(`\n2. RLS ENFORCEMENT:`);
  console.log(`   Primary RLS enabled tables: ${primRlsEnabled.length} / ${primaryRls.length}`);
  console.log(`   Primary RLS forced tables:  ${primRlsForced.length} / ${primaryRls.length}`);
  console.log(`   Staging RLS enabled tables: ${testRlsEnabled.length} / ${testRls.length}`);
  console.log(`   Staging RLS forced tables:  ${testRlsForced.length} / ${testRls.length}`);

  // 3. Policies
  const primaryPolicies = await prismaPrimary.$queryRaw`
    SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
  `;
  const testPolicies = await prismaTest.$queryRaw`
    SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
  `;

  console.log(`\n3. POLICIES:`);
  console.log(`   Primary policy count: ${primaryPolicies.length}`);
  console.log(`   Staging policy count: ${testPolicies.length}`);

  // 4. Helper Functions
  const primaryFuncs = await prismaPrimary.$queryRaw`
    SELECT proname, prosrc FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND proname IN ('fn_auth_lookup_user', 'current_app_hospital_id', 'current_app_user_role', 'current_app_user_id', 'current_app_patient_id')
    ORDER BY proname;
  `;
  const testFuncs = await prismaTest.$queryRaw`
    SELECT proname, prosrc FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND proname IN ('fn_auth_lookup_user', 'current_app_hospital_id', 'current_app_user_role', 'current_app_user_id', 'current_app_patient_id')
    ORDER BY proname;
  `;

  console.log(`\n4. SECURITY FUNCTIONS:`);
  console.log(`   Primary matching functions: ${primaryFuncs.map(f => f.proname).join(', ') || 'NONE'}`);
  console.log(`   Staging matching functions: ${testFuncs.map(f => f.proname).join(', ') || 'NONE'}`);

  // 5. Columns Comparison
  const primaryCols = await prismaPrimary.$queryRaw`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, column_name;
  `;
  const testCols = await prismaTest.$queryRaw`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, column_name;
  `;

  console.log(`\n5. COLUMNS:`);
  console.log(`   Primary total columns: ${primaryCols.length}`);
  console.log(`   Staging total columns: ${testCols.length}`);

  const primColMap = new Set(primaryCols.map(c => `${c.table_name}.${c.column_name}`));
  const testColMap = new Set(testCols.map(c => `${c.table_name}.${c.column_name}`));

  const colsInTestNotPrim = [...testColMap].filter(c => !primColMap.has(c));
  const colsInPrimNotTest = [...primColMap].filter(c => !testColMap.has(c));

  console.log(`   Columns in Staging but not Primary: ${colsInTestNotPrim.length === 0 ? 'None (identical)' : JSON.stringify(colsInTestNotPrim)}`);
  console.log(`   Columns in Primary but not Staging: ${colsInPrimNotTest.length === 0 ? 'None (identical)' : JSON.stringify(colsInPrimNotTest)}`);

  // 6. User Counts in Primary
  const userCount = await prismaPrimary.$queryRaw`SELECT count(*)::int as count FROM users;`;
  console.log(`\n6. AUTHORITATIVE RECORDS:`);
  console.log(`   Primary users count: ${userCount[0].count}`);

  await prismaPrimary.$disconnect();
  await prismaTest.$disconnect();
}

compareSchemas().catch(err => {
  console.error('Schema comparison error:', err);
  process.exit(1);
});

