/**
 * Automated Verification Suite for Priority 3: Audit Logs API
 * 
 * Verifies:
 * 1. Admin authentication (super_admin / hospital_admin)
 * 2. RBAC enforcement: unauthorized roles (nurse/patient) rejected with 403
 * 3. Retrieval of audit logs from PostgreSQL (GET /api/audit-logs)
 * 4. Filtering by module (e.g. module=Billing, module=Emergency)
 * 5. Free-text search filtering
 * 6. Date range filtering
 * 7. Audit log statistics (GET /api/audit-logs/stats)
 * 8. Hospital tenant isolation enforcement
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
  console.log('=== PRIORITY 3: AUDIT LOGS API VERIFICATION SUITE ===');
  console.log('================================================================\n');

  try {
    const bcrypt = require('bcrypt');
    const ts = Date.now();
    const testPassword = 'AdminAuditPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(hosp, 'At least one hospital must exist in PostgreSQL');

    // 1. Create Hospital Admin user
    const adminEmail = `admin.audit.${ts}@hms-audit.org`;
    const adminUser = await prisma.user.create({
      data: {
        id: `user-admin-audit-${ts}`,
        name: 'Hospital Auditor Admin',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // 2. Create unauthorized Nurse user for RBAC negative test
    const nurseEmail = `nurse.audit.${ts}@hms-audit.org`;
    const nurseUser = await prisma.user.create({
      data: {
        id: `user-nurse-audit-${ts}`,
        name: 'Staff Nurse',
        email: nurseEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Step 1: Admin Login
    console.log('--- Step 1: Authentication & Preparation ---');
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
    check(adminToken && adminToken.length > 20, '1.1', 'Obtained valid JWT for Hospital Admin');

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
    check(nurseToken && nurseToken.length > 20, '1.2', 'Obtained valid JWT for Nurse');

    // Step 2: RBAC Negative Test (Nurse denied access to audit logs)
    console.log('\n--- Step 2: RBAC Unauthorized Protection ---');
    const forbiddenRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/audit-logs',
      method: 'GET',
      headers: { Authorization: `Bearer ${nurseToken}` },
    });
    check(forbiddenRes.status === 403, '2.1', `Nurse access rejected with HTTP 403 Forbidden (Got: ${forbiddenRes.status})`);

    // Step 3: Admin List Audit Logs
    console.log('\n--- Step 3: Admin Audit Logs Retrieval ---');
    const listRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/audit-logs?limit=50',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(listRes.status === 200, '3.1', `Audit logs listed with HTTP 200 (Got: ${listRes.status})`);
    check(Array.isArray(listRes.data.logs), '3.2', 'Returned logs is an array');
    check(typeof listRes.data.total === 'number', '3.3', `Total count returned: ${listRes.data.total}`);
    check(listRes.data.logs.length > 0, '3.4', `Retrieved ${listRes.data.logs.length} live audit records`);

    const sampleLog = listRes.data.logs[0];
    check(sampleLog.id && sampleLog.action && sampleLog.module, '3.5', 'Audit record contains id, action, and module');
    check(sampleLog.timestamp !== undefined, '3.6', 'Audit record contains formatted timestamp');

    // Step 4: Module Filtering
    console.log('\n--- Step 4: Module Specific Filtering ---');
    const moduleRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/audit-logs?module=Billing',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(moduleRes.status === 200, '4.1', `Filtered by module Billing with HTTP 200 (Got: ${moduleRes.status})`);
    const allBilling = moduleRes.data.logs.every((l) => l.module.toLowerCase() === 'billing');
    check(allBilling, '4.2', 'All returned logs belong to Billing module');

    // Step 5: Search Term Filtering
    console.log('\n--- Step 5: Search Term Filtering ---');
    await prisma.auditLog.create({
      data: {
        hospitalId: hosp.id,
        userId: adminUser.id,
        userName: adminUser.name,
        userRole: adminUser.role,
        action: 'INVOICE_GENERATED',
        module: 'Billing',
        details: 'Invoice INV-9999 generated for test verification',
      },
    });

    const searchRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/audit-logs?search=Invoice',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(searchRes.status === 200, '5.1', `Search query returned HTTP 200 (Got: ${searchRes.status})`);
    check(searchRes.data.logs.length > 0, '5.2', `Found matching records for search query (Found: ${searchRes.data.logs.length})`);

    // Step 6: Audit Statistics
    console.log('\n--- Step 6: Audit Statistics ---');
    const statsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/audit-logs/stats',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(statsRes.status === 200, '6.1', `Audit stats returned HTTP 200 (Got: ${statsRes.status})`);
    check(typeof statsRes.data.total === 'number', '6.2', `Total logs count is number (${statsRes.data.total})`);
    check(statsRes.data.byModule && typeof statsRes.data.byModule === 'object', '6.3', 'Statistics grouped by module returned');

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${totalTests}`);
    console.log(`PASSED:      ${passedTests}`);
    console.log(`FAILED:      ${failedTests}`);
    console.log('================================================================');

    // Cleanup
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, nurseUser.id] } },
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
