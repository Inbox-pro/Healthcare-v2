/**
 * Automated Verification Suite for Priority 5: Blood Bank Management
 * 
 * Verifies:
 * 1. Nurse / Hospital Admin authentication
 * 2. RBAC negative test: unauthorized role (accountant) rejected with 403
 * 3. Retrieval of blood stock from PostgreSQL (GET /api/blood-bank/stock)
 * 4. Registering blood units (POST /api/blood-bank/stock)
 * 5. Updating blood stock details (PATCH /api/blood-bank/stock/:id)
 * 6. Adjusting units delta (PATCH /api/blood-bank/stock/:id/units)
 * 7. Blood bank statistics (GET /api/blood-bank/stats)
 * 8. Direct PostgreSQL database persistence in `blood_banks` table
 * 9. Real audit logging in `audit_logs` table
 */

const http = require('http');
const assert = require('assert');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function check(condition, testId, description) {
  totalTests++;
  if (condition) {
    console.log(`✅ [${testId}] ${description}`);
    passedTests++;
  } else {
    console.error(`❌ [${testId}] FAILED: ${description}`);
    failedTests++;
  }
}

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runSuite() {
  console.log('================================================================');
  console.log('=== PRIORITY 5: BLOOD BANK MANAGEMENT VERIFICATION SUITE ===');
  console.log('================================================================\n');

  try {
    const bcrypt = require('bcrypt');
    const ts = Date.now();
    const testPassword = 'BloodBankPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(hosp, 'At least one hospital must exist in PostgreSQL');

    // Create Nurse user (authorized for VIEW, EDIT)
    const nurseEmail = `nurse.blood.${ts}@hms-audit.org`;
    const nurseUser = await prisma.user.create({
      data: {
        id: `user-nurse-blood-${ts}`,
        name: 'Nurse Blood Bank Technician',
        email: nurseEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Create Admin user (authorized for CREATE)
    const adminEmail = `admin.blood.${ts}@hms-audit.org`;
    const adminUser = await prisma.user.create({
      data: {
        id: `user-admin-blood-${ts}`,
        name: 'Blood Bank Director',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Create Accountant user (unauthorized negative test)
    const acctEmail = `acct.blood.${ts}@hms-audit.org`;
    const acctUser = await prisma.user.create({
      data: {
        id: `user-acct-blood-${ts}`,
        name: 'Accountant Auditor',
        email: acctEmail,
        passwordHash,
        role: 'accountant',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Step 1: Login
    console.log('--- Step 1: Authentication ---');
    const nurseLoginRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { email: nurseEmail, password: testPassword }
    );
    assert(nurseLoginRes.status === 200, 'Nurse login must succeed');
    const nurseToken = nurseLoginRes.data.data?.accessToken || nurseLoginRes.data.tokens?.accessToken || nurseLoginRes.data.accessToken;
    check(nurseToken && nurseToken.length > 20, '1.1', 'Obtained valid JWT for Nurse');

    const adminLoginRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { email: adminEmail, password: testPassword }
    );
    assert(adminLoginRes.status === 200, 'Admin login must succeed');
    const adminToken = adminLoginRes.data.data?.accessToken || adminLoginRes.data.tokens?.accessToken || adminLoginRes.data.accessToken;
    check(adminToken && adminToken.length > 20, '1.2', 'Obtained valid JWT for Admin');

    const acctLoginRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { email: acctEmail, password: testPassword }
    );
    assert(acctLoginRes.status === 200, 'Accountant login must succeed');
    const acctToken = acctLoginRes.data.data?.accessToken || acctLoginRes.data.tokens?.accessToken || acctLoginRes.data.accessToken;
    check(acctToken && acctToken.length > 20, '1.3', 'Obtained valid JWT for Accountant');

    // Step 2: RBAC Protection
    console.log('\n--- Step 2: RBAC Protection ---');
    const forbiddenRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/blood-bank/stock',
      method: 'GET',
      headers: { Authorization: `Bearer ${acctToken}` },
    });
    check(forbiddenRes.status === 403, '2.1', `Accountant access rejected with HTTP 403 Forbidden (Got: ${forbiddenRes.status})`);

    // Step 3: List Blood Stock
    console.log('\n--- Step 3: List Blood Stock ---');
    const listRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/blood-bank/stock',
      method: 'GET',
      headers: { Authorization: `Bearer ${nurseToken}` },
    });
    check(listRes.status === 200, '3.1', `Blood stock listed with HTTP 200 (Got: ${listRes.status})`);
    check(Array.isArray(listRes.data), '3.2', 'Blood stock is returned as array');
    check(listRes.data.length >= 8, '3.3', `All 8 standard blood groups initialized in PostgreSQL (Found: ${listRes.data.length})`);

    const firstGroup = listRes.data[0];
    check(firstGroup.id && firstGroup.bloodGroup, '3.4', `Blood group entry verified: ${firstGroup.bloodGroup}`);

    // Step 4: Register New Blood Batch
    console.log('\n--- Step 4: Register Blood Stock Batch ---');
    const createPayload = {
      bloodGroup: 'O-',
      unitsAvailable: 25,
      expiryDate: '2026-11-30',
      storageLocation: 'Cryo-Freezer Bay 03',
      donorId: `DONOR-${ts}`,
      status: 'Available',
    };

    const createRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/blood-bank/stock',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      },
      createPayload
    );
    check(createRes.status === 201, '4.1', `Blood stock batch created with HTTP 201 (Got: ${createRes.status})`);
    check(createRes.data.bloodGroup === 'O-', '4.2', 'Blood group mapped correctly to display format O-');
    check(createRes.data.unitsAvailable === 25, '4.3', 'Units registered correctly: 25');

    const createdId = createRes.data.id;

    // Step 5: Adjust Units (+5 units)
    console.log('\n--- Step 5: Adjust Blood Units ---');
    const adjustRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/blood-bank/stock/${createdId}/units`,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${nurseToken}`,
        },
      },
      { delta: 5, reason: 'Voluntary blood drive donation batch' }
    );
    check(adjustRes.status === 200, '5.1', `Units adjusted with HTTP 200 (Got: ${adjustRes.status})`);
    check(adjustRes.data.unitsAvailable === 30, '5.2', `Units updated to 30 (Got: ${adjustRes.data.unitsAvailable})`);

    // Step 6: Update Blood Stock Details
    console.log('\n--- Step 6: Update Blood Stock Details ---');
    const updateRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/blood-bank/stock/${createdId}`,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${nurseToken}`,
        },
      },
      { storageLocation: 'Cold Vault Shelf B2' }
    );
    check(updateRes.status === 200, '6.1', `Storage location updated with HTTP 200 (Got: ${updateRes.status})`);
    check(updateRes.data.storageLocation === 'Cold Vault Shelf B2', '6.2', 'Storage location verified');

    // Step 7: Blood Bank Statistics
    console.log('\n--- Step 7: Blood Bank Statistics ---');
    const statsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/blood-bank/stats',
      method: 'GET',
      headers: { Authorization: `Bearer ${nurseToken}` },
    });
    check(statsRes.status === 200, '7.1', `Stats returned with HTTP 200 (Got: ${statsRes.status})`);
    check(typeof statsRes.data.totalUnits === 'number', '7.2', `Total units is number: ${statsRes.data.totalUnits}`);
    check(typeof statsRes.data.criticalGroups === 'number', '7.3', 'Critical groups count returned');

    // Step 8: Direct PostgreSQL Persistence
    console.log('\n--- Step 8: Direct PostgreSQL Persistence ---');
    const pgRecord = await prisma.bloodBank.findUnique({
      where: { id: createdId },
    });
    check(pgRecord !== null, '8.1', 'Record physically exists in PostgreSQL blood_banks table');
    check(pgRecord?.unitsAvailable === 30, '8.2', 'UnitsAvailable in PostgreSQL equals 30');
    check(pgRecord?.storageLocation === 'Cold Vault Shelf B2', '8.3', 'Storage location in PostgreSQL equals Cold Vault Shelf B2');

    // Step 9: Audit Logs in PostgreSQL
    console.log('\n--- Step 9: Audit Log Verification ---');
    const auditLogs = await prisma.auditLog.findMany({
      where: { module: 'BloodBank' },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    check(auditLogs.length > 0, '9.1', `Blood bank audit logs found in PostgreSQL (Found: ${auditLogs.length})`);
    const actions = auditLogs.map((l) => l.action);
    check(actions.includes('BLOOD_STOCK_CREATED') || actions.includes('BLOOD_UNITS_ADJUSTED'), '9.2', 'Audit action BLOOD_STOCK_CREATED or BLOOD_UNITS_ADJUSTED verified');

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${totalTests}`);
    console.log(`PASSED:      ${passedTests}`);
    console.log(`FAILED:      ${failedTests}`);
    console.log('================================================================');

    // Cleanup
    await prisma.user.deleteMany({
      where: { id: { in: [nurseUser.id, adminUser.id, acctUser.id] } },
    }).catch(() => null);

    if (failedTests > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal suite error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runSuite();

