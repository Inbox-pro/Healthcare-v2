/**
 * Comprehensive Test Suite for Application Tenant Context Infrastructure (Phase 3.3)
 *
 * Covers:
 * 1. Typed TenantContextService validation (super-admin, patient, staff, unauthenticated, system)
 * 2. Client-supplied hospital ID tampering rejection (zero-trust client payload)
 * 3. Asynchronous execution chain & concurrent requests context isolation (AsyncLocalStorage)
 * 4. Missing context & invalid context exception handling (getRequiredContext, getHospitalId)
 * 5. Database transaction-local context setting, cleanup, and rollback (PrismaService.withTenantContext & applyTenantContext)
 * 6. Nested transactions and atomicity preservation
 * 7. End-to-end HTTP tests (unauthenticated health/login, concurrent requests, tampering prevention)
 */

const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(path.join(
  __dirname,
  '../backend/node_modules/@prisma/client',
));
const { TenantContextService } = require(path.join(
  __dirname,
  '../backend/dist/database/tenant-context.service.js',
));
const { PrismaService } = require(path.join(
  __dirname,
  '../backend/dist/database/prisma.service.js',
));

const BASE_URL = 'http://localhost:5000/api';

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, description) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ✅ PASS: ${description}`);
  } else {
    failedAssertions++;
    console.error(`  ❌ FAIL: ${description}`);
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function httpRequest(endpoint, method = 'GET', body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {}

  return { status: res.status, data };
}

async function run() {
  console.log('================================================================');
  console.log('=== PHASE 3.3: APPLICATION TENANT CONTEXT TEST SUITE ===');
  console.log('================================================================\n');

  const tenantService = new TenantContextService();
  const prisma = new PrismaService(tenantService);
  await prisma.onModuleInit();

  // --- SUITE 1: TYPED CONTEXT CONSTRUCTION & ZERO-TRUST TAMPERING ---
  console.log('--- 1. Testing TenantContext Construction & Zero-Trust Invariants ---');

  // Super Admin
  const superAdminCtx = tenantService.createFromVerifiedUser({
    id: 'usr-super-1',
    role: 'super_admin',
    hospitalId: null,
  });
  assert(superAdminCtx.isSuperAdmin === true, '1. Super admin context has isSuperAdmin = true');
  assert(superAdminCtx.role === 'super_admin', '2. Super admin role normalized to lowercase');
  assert(superAdminCtx.isUnauthenticated === false, '3. Super admin is marked authenticated');

  // Patient
  const patientCtx = tenantService.createFromVerifiedUser({
    id: 'usr-patient-1',
    role: 'patient',
    hospitalId: 'hosp-101',
    patientId: 'pat-999',
  });
  assert(patientCtx.isPatient === true, '4. Patient context has isPatient = true');
  assert(patientCtx.patientId === 'pat-999', '5. Patient ID properly bound to context');
  assert(patientCtx.hospitalId === 'hosp-101', '6. Patient hospital ID properly bound');

  // Staff (Doctor)
  const doctorCtx = tenantService.createFromVerifiedUser({
    id: 'usr-doctor-1',
    role: 'doctor',
    hospitalId: 'hosp-101',
  });
  assert(doctorCtx.isSuperAdmin === false, '7. Doctor has isSuperAdmin = false');
  assert(doctorCtx.isPatient === false, '8. Doctor has isPatient = false');
  assert(doctorCtx.hospitalId === 'hosp-101', '9. Doctor hospitalId preserved');

  // Unauthenticated caller
  const unauthCtx = tenantService.createFromVerifiedUser(undefined);
  assert(unauthCtx.isUnauthenticated === true, '10. Undefined user yields isUnauthenticated = true');
  assert(unauthCtx.isSuperAdmin === false, '11. Undefined user NEVER grants isSuperAdmin');
  assert(unauthCtx.hospitalId === null, '12. Undefined user yields hospitalId = null');

  // Client Tampering Immunity (Never extracts from request parameters)
  const tamperedUser = {
    id: 'legit-id',
    role: 'doctor',
    hospitalId: 'legit-hospital-1',
    body: { hospitalId: 'evil-hospital-2' },
    query: { hospitalId: 'evil-hospital-3' },
    headers: { 'x-hospital-id': 'evil-hospital-4' },
  };
  const safeCtx = tenantService.createFromVerifiedUser(tamperedUser);
  assert(safeCtx.hospitalId === 'legit-hospital-1', '13. Zero-trust: Client payload hospitalId injection completely ignored');

  // --- SUITE 2: MISSING & INVALID CONTEXT EXCEPTION HANDLING ---
  console.log('\n--- 2. Testing Missing & Invalid Context Exception Handling ---');

  // getRequiredContext throws when outside context or unauthenticated
  let threwUnauth = false;
  try {
    tenantService.run(unauthCtx, () => {
      tenantService.getRequiredContext();
    });
  } catch (e) {
    threwUnauth = e.status === 401 || e.message.includes('Authentication required');
  }
  assert(threwUnauth, '14. getRequiredContext() throws UnauthorizedException on unauthenticated context');

  // Staff without assigned hospital throws ForbiddenException
  let threwNoHosp = false;
  const unassignedStaffCtx = tenantService.createFromVerifiedUser({
    id: 'staff-no-hosp',
    role: 'nurse',
    hospitalId: null,
  });
  try {
    tenantService.run(unassignedStaffCtx, () => {
      tenantService.getHospitalId();
    });
  } catch (e) {
    threwNoHosp = e.status === 403 || e.message.includes('not assigned to an active hospital');
  }
  assert(threwNoHosp, '15. getHospitalId() throws ForbiddenException when facility staff lacks hospital assignment');

  // System Context grants authorized system execution
  let systemExecuted = false;
  await tenantService.runSystemContext(async () => {
    const ctx = tenantService.getContext();
    assert(ctx?.isSystemOperation === true, '16. runSystemContext sets isSystemOperation = true');
    assert(tenantService.isSuperAdmin() === true, '17. System operation has super admin privileges');
    systemExecuted = true;
  });
  assert(systemExecuted, '18. runSystemContext executed callback successfully');

  // --- SUITE 3: ASYNCHRONOUS EXECUTION & CONCURRENCY ISOLATION ---
  console.log('\n--- 3. Testing Asynchronous Concurrency Isolation (AsyncLocalStorage) ---');

  const taskA = tenantService.run(
    tenantService.createFromVerifiedUser({ id: 'doc-A', role: 'doctor', hospitalId: 'HOSP-A' }),
    async () => {
      await delay(25);
      const midCtx = tenantService.getContext();
      await delay(25);
      const endCtx = tenantService.getContext();
      return { mid: midCtx?.hospitalId, end: endCtx?.hospitalId };
    },
  );

  const taskB = tenantService.run(
    tenantService.createFromVerifiedUser({ id: 'doc-B', role: 'doctor', hospitalId: 'HOSP-B' }),
    async () => {
      await delay(10);
      const midCtx = tenantService.getContext();
      await delay(35);
      const endCtx = tenantService.getContext();
      return { mid: midCtx?.hospitalId, end: endCtx?.hospitalId };
    },
  );

  const [resA, resB] = await Promise.all([taskA, taskB]);
  assert(resA.mid === 'HOSP-A' && resA.end === 'HOSP-A', '19. Task A preserved Hospital A across async delays');
  assert(resB.mid === 'HOSP-B' && resB.end === 'HOSP-B', '20. Task B preserved Hospital B across async delays');
  assert(resA.mid !== resB.mid, '21. Concurrent requests maintained strict context isolation');

  // --- SUITE 4: PRISMA TRANSACTION-LOCAL CONTEXT & CLEANUP ---
  console.log('\n--- 4. Testing Prisma withTenantContext & Cleanup (No Pool Leakage) ---');

  if (prisma.isAvailable) {
    // 1. Context applied inside transaction
    const txResult = await prisma.withTenantContext(
      { hospitalId: 'HOSP-TEST-ALPHA', role: 'doctor', userId: 'user-alpha' },
      async (tx) => {
        const rows = await tx.$queryRawUnsafe(`
          SELECT current_setting('app.current_hospital_id', true) AS hosp,
                 current_setting('app.current_user_role', true) AS role,
                 current_setting('app.current_user_id', true) AS uid;
        `);
        return rows[0];
      },
    );
    assert(txResult.hosp === 'HOSP-TEST-ALPHA', '22. withTenantContext set app.current_hospital_id in transaction');
    assert(txResult.role === 'doctor', '23. withTenantContext set app.current_user_role in transaction');
    assert(txResult.uid === 'user-alpha', '24. withTenantContext set app.current_user_id in transaction');

    // 2. Verification of non-leakage: variable resets after transaction ends
    const postTxRows = await prisma.$queryRawUnsafe(`
      SELECT NULLIF(current_setting('app.current_hospital_id', true), '') AS hosp;
    `);
    assert(postTxRows[0].hosp === null, '25. Transaction-local variable evaporated after transaction end (NO pool leakage)');

    // 3. Rollback safety: variable evaporates even on transaction error
    let threwTxError = false;
    try {
      await prisma.withTenantContext(
        { hospitalId: 'HOSP-ERROR-CHECK' },
        async (tx) => {
          throw new Error('Intentional transaction test abort');
        },
      );
    } catch {
      threwTxError = true;
    }
    assert(threwTxError, '26. Transaction error handled properly');
    const postErrorRows = await prisma.$queryRawUnsafe(`
      SELECT NULLIF(current_setting('app.current_hospital_id', true), '') AS hosp;
    `);
    assert(postErrorRows[0].hosp === null, '27. Variable evaporated after rollback (NO pool leakage on abort)');

    // 4. Nested transaction preservation: applyTenantContext on existing $transaction
    const nestedResult = await prisma.$transaction(async (tx) => {
      // Service uses existing interactive transaction and calls applyTenantContext
      await prisma.applyTenantContext(tx, { hospitalId: 'HOSP-NESTED', role: 'nurse' });
      const rows = await tx.$queryRawUnsafe(`
        SELECT current_setting('app.current_hospital_id', true) AS hosp;
      `);
      return rows[0].hosp;
    });
    assert(nestedResult === 'HOSP-NESTED', '28. applyTenantContext on existing interactive transaction preserves atomicity');
  } else {
    console.log('  ⚠️ Skipping direct PostgreSQL queries (Prisma running in fallback mode)');
  }

  // --- SUITE 5: END-TO-END HTTP REQUESTS WITH LIVE BACKEND ---
  console.log('\n--- 5. Testing HTTP End-to-End Interceptor Lifecycle ---');

  // 1. Health check works without context
  const health = await httpRequest('/health');
  assert(health.status === 200 && health.data?.status === 'ok', '29. GET /api/health works without tenant context');

  // 2. Login works without pre-existing context
  const loginRes = await httpRequest('/auth/login', 'POST', {
    email: 'admin@demo.com',
    password: 'Password123!',
  });
  const adminToken = loginRes.data?.data?.accessToken;
  assert(loginRes.status === 200 && !!adminToken, '30. POST /api/auth/login succeeds without pre-existing context');

  // 3. Authenticate Doctor A
  const docLogin = await httpRequest('/auth/login', 'POST', {
    email: 'doctor@demo.com',
    password: 'Password123!',
  });
  const docToken = docLogin.data?.data?.accessToken;
  const docUser = docLogin.data?.data?.user;
  assert(docLogin.status === 200 && !!docToken, '31. Doctor A logs in and obtains token');

  // 4. Authenticated request with tenant context
  const notifs = await httpRequest('/notifications', 'GET', null, docToken);
  assert(notifs.status === 200 && Array.isArray(notifs.data?.notifications), '32. Authenticated GET /api/notifications executes with established context');

  // 5. Tampering rejection: Doctor A supplies mismatched hospitalId in body
  const tamperAttempt = await httpRequest(
    '/notifications',
    'POST',
    {
      title: 'Tamper Attempt',
      message: 'Malicious hospitalId in body',
      hospitalId: '00000000-0000-0000-0000-000000009999',
    },
    docToken,
  );
  assert(tamperAttempt.status === 403, '33. Client-supplied hospitalId tampering is rejected with 403 Forbidden');

  // 6. Concurrent HTTP requests with different tokens
  const patLogin = await httpRequest('/auth/login', 'POST', {
    email: 'patient@demo.com',
    password: 'Password123!',
  });
  const patToken = patLogin.data?.data?.accessToken;

  const [reqDoc, reqPat] = await Promise.all([
    httpRequest('/notifications', 'GET', null, docToken),
    httpRequest('/notifications', 'GET', null, patToken),
  ]);
  assert(reqDoc.status === 200, '34. Concurrent Doctor HTTP request completed with status 200');
  assert(reqPat.status === 200, '35. Concurrent Patient HTTP request completed with status 200');

  console.log('\n================================================================');
  console.log(`TOTAL ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED: ${passedAssertions}`);
  console.log(`FAILED: ${failedAssertions}`);
  console.log('================================================================\n');

  await prisma.$disconnect();

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
