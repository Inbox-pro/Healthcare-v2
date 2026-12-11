const path = require('path');
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const bcrypt = require(path.join(__dirname, '../backend/node_modules/bcrypt'));

const prisma = new PrismaClient();

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (condition) {
    console.log(`  ✅ PASS: ${total}. ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${total}. ${message}`);
  }
}

async function run() {
  console.log('================================================================');
  console.log('=== PHASE 3.4 — PRE-AUTH LOOKUP FUNCTION & SECURITY TEST ===');
  console.log('================================================================\n');

  try {
    // 1. Create the SECURITY DEFINER function
    console.log('--- 1. Creating Safe SECURITY DEFINER Function ---');
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION public.fn_auth_lookup_user(lookup_email text)
      RETURNS TABLE (
          "id" text,
          "customId" text,
          "name" text,
          "email" text,
          "passwordHash" text,
          "role" text,
          "hospitalId" text,
          "doctorId" text,
          "patientId" text,
          "doctorCode" text,
          "patientCode" text,
          "department" text,
          "phone" text,
          "avatar" text,
          "status" text,
          "isLocked" boolean,
          "isActive" boolean,
          "lastActivity" bigint
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, public, pg_temp
      AS $$
      DECLARE
          clean_email text;
      BEGIN
          clean_email := lower(trim(lookup_email));
          IF clean_email IS NULL OR clean_email = '' THEN
              RETURN;
          END IF;

          RETURN QUERY
          SELECT 
              u."id"::text,
              u."customId"::text,
              u."name"::text,
              u."email"::text,
              u."passwordHash"::text,
              u."role"::text,
              u."hospitalId"::text,
              u."doctorId"::text,
              u."patientId"::text,
              u."doctorCode"::text,
              u."patientCode"::text,
              u."department"::text,
              u."phone"::text,
              u."avatar"::text,
              u."status"::text,
              u."isLocked",
              u."isActive",
              u."lastActivity"
          FROM public.users u
          WHERE lower(trim(u."email")) = clean_email
          LIMIT 1;
      END;
      $$;
    `);
    await prisma.$executeRawUnsafe(`REVOKE ALL ON FUNCTION public.fn_auth_lookup_user(text) FROM PUBLIC;`);
    await prisma.$executeRawUnsafe(`GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(text) TO CURRENT_USER;`);
    console.log('  Function public.fn_auth_lookup_user created and secured.');

    // 2. Setup known test users for verification
    console.log('\n--- 2. Setting Up Test Personas ---');
    const ts = Date.now();
    const testPassword = 'SafePassword2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    const hospId = hosp ? hosp.id : null;

    // Active User
    const activeEmail = `active.auth.${ts}@example.com`;
    const activeUser = await prisma.user.create({
      data: {
        id: `user-active-${ts}`,
        name: 'Active Test Doctor',
        email: activeEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hospId,
        status: 'Active',
        isActive: true,
        isLocked: false,
      },
    });

    // Inactive User
    const inactiveEmail = `inactive.auth.${ts}@example.com`;
    await prisma.user.create({
      data: {
        id: `user-inactive-${ts}`,
        name: 'Inactive Test Nurse',
        email: inactiveEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: hospId,
        status: 'Inactive',
        isActive: false,
        isLocked: false,
      },
    });

    // Locked User
    const lockedEmail = `locked.auth.${ts}@example.com`;
    await prisma.user.create({
      data: {
        id: `user-locked-${ts}`,
        name: 'Locked Test Staff',
        email: lockedEmail,
        passwordHash,
        role: 'receptionist',
        hospitalId: hospId,
        status: 'Locked',
        isActive: true,
        isLocked: true,
      },
    });

    // Suspended User
    const suspendedEmail = `suspended.auth.${ts}@example.com`;
    await prisma.user.create({
      data: {
        id: `user-suspended-${ts}`,
        name: 'Suspended Test User',
        email: suspendedEmail,
        passwordHash,
        role: 'pharmacist',
        hospitalId: hospId,
        status: 'Suspended',
        isActive: true,
        isLocked: false,
      },
    });

    // 3. Test Valid User Lookup
    console.log('\n--- 3. Testing Valid User Lookup ---');
    const lookup1 = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      activeEmail
    );
    assert(Array.isArray(lookup1) && lookup1.length === 1, 'Lookup returns exactly 1 row for valid user');
    const u1 = lookup1[0];
    assert(u1.email === activeEmail, 'Email matches active user email');
    assert(u1.role === 'doctor', 'Role matches user role');
    assert(u1.hospitalId === hospId, 'Hospital ID matches user hospitalId');
    assert(u1.isActive === true, 'isActive is true');
    assert(u1.isLocked === false, 'isLocked is false');
    assert(u1.status === 'Active', 'status is Active');
    const pwMatch = await bcrypt.compare(testPassword, u1.passwordHash);
    assert(pwMatch === true, 'Password hash matches valid password via bcrypt');

    // 4. Test Email Normalization & Case Insensitivity
    console.log('\n--- 4. Testing Email Normalization & Case Insensitivity ---');
    const lookupUpper = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      `   ${activeEmail.toUpperCase()}   `
    );
    assert(Array.isArray(lookupUpper) && lookupUpper.length === 1, 'Upper-cased and padded email finds valid user');
    assert(lookupUpper[0].id === activeUser.id, 'Resolved ID matches active user ID');

    // 5. Test Unknown User
    console.log('\n--- 5. Testing Unknown User Lookup ---');
    const lookupUnknown = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      `unknown.user.${ts}@doesnotexist.org`
    );
    assert(Array.isArray(lookupUnknown) && lookupUnknown.length === 0, 'Unknown user returns 0 rows (no exception)');

    // 6. Test Inactive, Locked, and Suspended Account Fields
    console.log('\n--- 6. Testing Inactive, Locked, and Suspended Status ---');
    const lookupInactive = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      inactiveEmail
    );
    assert(lookupInactive.length === 1 && lookupInactive[0].isActive === false, 'Inactive user has isActive = false');
    assert(lookupInactive[0].status === 'Inactive', 'Inactive user has status = Inactive');

    const lookupLocked = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      lockedEmail
    );
    assert(lookupLocked.length === 1 && lookupLocked[0].isLocked === true, 'Locked user has isLocked = true');
    assert(lookupLocked[0].status === 'Locked', 'Locked user has status = Locked');

    const lookupSuspended = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      suspendedEmail
    );
    assert(lookupSuspended.length === 1 && lookupSuspended[0].status === 'Suspended', 'Suspended user has status = Suspended');

    // 7. Test Anti-Enumeration & Injection Resistance
    console.log('\n--- 7. Testing Anti-Enumeration & SQL Injection Resistance ---');
    const emptyLookup = await prisma.$queryRawUnsafe('SELECT * FROM public.fn_auth_lookup_user($1)', '');
    assert(emptyLookup.length === 0, 'Empty string returns 0 rows');

    const nullLookup = await prisma.$queryRawUnsafe('SELECT * FROM public.fn_auth_lookup_user($1)', null);
    assert(nullLookup.length === 0, 'Null email returns 0 rows');

    const wildcardLookup = await prisma.$queryRawUnsafe('SELECT * FROM public.fn_auth_lookup_user($1)', '%');
    assert(wildcardLookup.length === 0, 'Wildcard % returns 0 rows (anti-enumeration)');

    const orInjectionLookup = await prisma.$queryRawUnsafe(
      'SELECT * FROM public.fn_auth_lookup_user($1)',
      `' OR 1=1 --`
    );
    assert(orInjectionLookup.length === 0, 'SQL injection payload returns 0 rows');

    // 8. Test Function Metadata & Security Attributes in pg_proc
    console.log('\n--- 8. Verifying Function Security Metadata ---');
    const procInfo = await prisma.$queryRawUnsafe(`
      SELECT 
        p.proname,
        p.prosecdef as is_security_definer,
        p.proconfig as settings,
        pg_get_userbyid(p.proowner) as owner
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'fn_auth_lookup_user';
    `);
    assert(procInfo.length === 1, 'Function registered in pg_proc');
    assert(procInfo[0].is_security_definer === true, 'prosecdef is TRUE (SECURITY DEFINER enforced)');
    const settings = procInfo[0].settings || [];
    const hasSearchPath = settings.some(s => s.startsWith('search_path='));
    assert(hasSearchPath, `search_path is fixed securely: ${settings.join(', ')}`);

    // Clean up test records
    await prisma.user.deleteMany({
      where: {
        id: { in: [`user-active-${ts}`, `user-inactive-${ts}`, `user-locked-${ts}`, `user-suspended-${ts}`] }
      }
    });

  } catch (err) {
    console.error('Fatal error during test:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  console.log('\n================================================================');
  console.log(`TOTAL ASSERTIONS: ${total}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${total - passed}`);
  console.log('================================================================');
  if (passed !== total) process.exit(1);
}

run();
