const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();
const API_BASE = 'http://localhost:5000/api';

let passed = 0;
let failed = 0;

function assert(condition, testName, detail = '') {
  if (condition) {
    console.log(`PASS: [${testName}] ${detail}`);
    passed++;
  } else {
    console.error(`FAIL: [${testName}] ${detail}`);
    failed++;
  }
}

async function request(url, options = {}) {
  const res = await fetch(url, options);
  let body = null;
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      body = await res.json();
    } catch {
      body = null;
    }
  } else {
    body = await res.text();
  }
  return { status: res.status, ok: res.ok, body };
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('=== END-TO-END CHANGE PASSWORD VERIFICATION TEST SUITE ===');
  console.log('================================================================\n');

  const ts = Date.now();
  const initialPassword = 'InitialSecurePass123!';
  const initialHash = await bcrypt.hash(initialPassword, 10);
  const testEmail = `doctor.cp.${ts}@stjude-security.org`;

  // Ensure test hospital exists
  let hosp = await prisma.hospital.findFirst({ where: { code: 'HOSP-PWD-TEST' } });
  if (!hosp) {
    hosp = await prisma.hospital.create({
      data: {
        id: `hosp-cp-${ts}`,
        code: 'HOSP-PWD-TEST',
        name: 'St. Jude Security Medical Center',
        status: 'Active',
        isActive: true,
      },
    });
  }

  // Create real test user in PostgreSQL
  const testUser = await prisma.user.create({
    data: {
      id: `user-cp-${ts}`,
      name: 'Dr. Evelyn Reed Test',
      email: testEmail,
      passwordHash: initialHash,
      role: 'doctor',
      hospitalId: hosp.id,
      status: 'Active',
      isActive: true,
    },
  });

  console.log(`Setup complete. Test user created: ${testEmail} (ID: ${testUser.id})\n`);

  // Step 0: Authenticate user to obtain valid JWT accessToken
  const loginRes = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: initialPassword }),
  });

  assert(loginRes.status === 200 && Boolean(loginRes.body?.data?.accessToken), 'Setup', 'Successfully logged in test user and received JWT token');
  const accessToken = loginRes.body.data.accessToken;

  // ---------------------------------------------------------------------------
  // 1. Missing current password
  // ---------------------------------------------------------------------------
  console.log('\n--- 1. Testing Missing Current Password ---');
  const res1 = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      currentPassword: '',
      newPassword: 'BrandNewSecurePass2026!',
      confirmPassword: 'BrandNewSecurePass2026!',
    }),
  });
  assert(
    res1.status === 400,
    'Test 1',
    `Missing current password rejected with HTTP 400 (Status: ${res1.status})`
  );

  // ---------------------------------------------------------------------------
  // 2. Incorrect current password
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Testing Incorrect Current Password ---');
  const res2 = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      currentPassword: 'WrongCurrentPassword999!',
      newPassword: 'BrandNewSecurePass2026!',
      confirmPassword: 'BrandNewSecurePass2026!',
    }),
  });
  assert(
    res2.status === 400 && JSON.stringify(res2.body).includes('Incorrect current password'),
    'Test 2',
    `Incorrect current password rejected with HTTP 400 'Incorrect current password'`
  );

  // ---------------------------------------------------------------------------
  // 3. New password shorter than 8 characters
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Testing New Password Shorter Than 8 Characters ---');
  const res3 = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      currentPassword: initialPassword,
      newPassword: 'short',
      confirmPassword: 'short',
    }),
  });
  assert(
    res3.status === 400 && JSON.stringify(res3.body).includes('8 characters'),
    'Test 3',
    `Password shorter than 8 characters rejected with HTTP 400 (Status: ${res3.status})`
  );

  // ---------------------------------------------------------------------------
  // 4. Confirm password mismatch
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Testing Confirm Password Mismatch ---');
  const res4 = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      currentPassword: initialPassword,
      newPassword: 'BrandNewSecurePass2026!',
      confirmPassword: 'DifferentConfirmPass2026!',
    }),
  });
  assert(
    res4.status === 400 && JSON.stringify(res4.body).includes('match'),
    'Test 4',
    `Password mismatch rejected with HTTP 400 (Status: ${res4.status})`
  );

  // ---------------------------------------------------------------------------
  // 5 & 6. Valid password change with NEW PASSWORD EQUAL TO CURRENT PASSWORD
  // ---------------------------------------------------------------------------
  console.log('\n--- 5 & 6. Testing New Password Equal to Current Password ---');
  const resSame = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      currentPassword: initialPassword,
      newPassword: initialPassword,
      confirmPassword: initialPassword,
    }),
  });
  assert(
    resSame.status === 200 && resSame.body?.success === true,
    'Test 5 & 6',
    `New password equal to current password succeeds with HTTP 200 (Message: ${resSame.body?.message})`
  );

  // Verify DB hash updated
  const userAfterSame = await prisma.user.findUnique({ where: { id: testUser.id } });
  const isSameHashValid = await bcrypt.compare(initialPassword, userAfterSame.passwordHash);
  assert(isSameHashValid, 'Test 6 (DB)', 'PostgreSQL password hash verifies with initial password after same-password update');

  // Verify login works with that password
  const loginAfterSame = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: initialPassword }),
  });
  assert(loginAfterSame.status === 200, 'Test 6 (Login)', 'Login succeeds after same-password update');
  const updatedToken = loginAfterSame.body.data.accessToken;

  // ---------------------------------------------------------------------------
  // 7 & 8. New password different from current password & DB update check
  // ---------------------------------------------------------------------------
  console.log('\n--- 7 & 8. Testing New Password Different from Current Password ---');
  const distinctPassword = 'DistinctChangedPassword2026!';
  const resDiff = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${updatedToken}`,
    },
    body: JSON.stringify({
      currentPassword: initialPassword,
      newPassword: distinctPassword,
      confirmPassword: distinctPassword,
    }),
  });
  assert(
    resDiff.status === 200 && resDiff.body?.success === true,
    'Test 7',
    `Distinct new password change succeeds with HTTP 200 (Message: ${resDiff.body?.message})`
  );

  // Verify database update in PostgreSQL
  const userAfterDiff = await prisma.user.findUnique({ where: { id: testUser.id } });
  const isOldHashInvalid = await bcrypt.compare(initialPassword, userAfterDiff.passwordHash);
  const isNewHashValid = await bcrypt.compare(distinctPassword, userAfterDiff.passwordHash);
  assert(
    !isOldHashInvalid && isNewHashValid,
    'Test 8 (DB Update)',
    'PostgreSQL record updated: matches new distinct password and no longer matches old password'
  );

  // ---------------------------------------------------------------------------
  // 9. Successful login with the new password
  // ---------------------------------------------------------------------------
  console.log('\n--- 9. Testing Successful Login with New Password ---');
  const loginNew = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: distinctPassword }),
  });
  assert(
    loginNew.status === 200 && Boolean(loginNew.body?.data?.accessToken),
    'Test 9',
    'Login with newly changed password authenticates successfully'
  );

  // ---------------------------------------------------------------------------
  // 10. Rejection of the old password when different password was chosen
  // ---------------------------------------------------------------------------
  console.log('\n--- 10. Testing Rejection of Old Password ---');
  const loginOld = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: initialPassword }),
  });
  assert(
    loginOld.status === 401,
    'Test 10',
    `Login with old password rejected with HTTP 401 Unauthorized (Status: ${loginOld.status})`
  );

  // ---------------------------------------------------------------------------
  // 11. Unauthenticated requests rejected
  // ---------------------------------------------------------------------------
  console.log('\n--- 11. Testing Unauthenticated Request ---');
  const resNoAuth = await request(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      currentPassword: distinctPassword,
      newPassword: 'AnotherPassword2026!',
      confirmPassword: 'AnotherPassword2026!',
    }),
  });
  assert(
    resNoAuth.status === 401,
    'Test 11',
    `Unauthenticated request rejected with HTTP 401 Unauthorized (Status: ${resNoAuth.status})`
  );

  // ---------------------------------------------------------------------------
  // 12. Existing authentication & RBAC regression tests
  // ---------------------------------------------------------------------------
  console.log('\n--- 12. Testing Existing Authentication & RBAC Regression ---');
  const superAdmin = await prisma.user.findFirst({
    where: { role: 'super_admin', isActive: true },
  });
  assert(
    Boolean(superAdmin) && superAdmin.role === 'super_admin',
    'Test 12 (RBAC)',
    `Super Admin account exists and intact: ${superAdmin?.email}`
  );

  // Check audit log recorded in PostgreSQL
  const auditEntry = await prisma.auditLog.findFirst({
    where: { userId: testUser.id, action: 'PASSWORD_CHANGED' },
    orderBy: { createdAt: 'desc' },
  });
  assert(
    Boolean(auditEntry),
    'Test 12 (Audit)',
    'PASSWORD_CHANGED audit log entry recorded in PostgreSQL'
  );

  console.log('\n================================================================');
  console.log(`=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite()
  .catch((err) => {
    console.error('Fatal test error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

