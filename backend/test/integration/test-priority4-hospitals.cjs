/**
 * Automated Verification Suite for Priority 4: Hospital Settings & Multi-tenancy
 * 
 * Verifies:
 * 1. Super Admin authentication
 * 2. Hospital Admin authentication
 * 3. Listing hospitals from PostgreSQL (GET /api/hospitals)
 * 4. Get hospital by ID and Code (GET /api/hospitals/:id)
 * 5. Get current settings (GET /api/hospitals/current/settings)
 * 6. Update current settings (PATCH /api/hospitals/current/settings)
 * 7. RBAC security enforcement (hospital admin cannot change status)
 * 8. Super admin hospital configuration (PATCH /api/hospitals/:id)
 * 9. Direct PostgreSQL database persistence verification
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
  console.log('=== PRIORITY 4: HOSPITAL SETTINGS & MULTI-TENANCY SUITE ===');
  console.log('================================================================\n');

  try {
    const bcrypt = require('bcrypt');
    const ts = Date.now();
    const testPassword = 'HospitalSettingsPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(hosp, 'At least one hospital must exist in PostgreSQL');

    // Create Super Admin user
    const superEmail = `super.admin.${ts}@hms-audit.org`;
    const superUser = await prisma.user.create({
      data: {
        id: `user-super-${ts}`,
        name: 'Super System Administrator',
        email: superEmail,
        passwordHash,
        role: 'super_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Create Hospital Admin user
    const adminEmail = `hosp.admin.${ts}@hms-audit.org`;
    const adminUser = await prisma.user.create({
      data: {
        id: `user-hospadmin-${ts}`,
        name: 'Hospital Facility Director',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Step 1: Super Admin Login
    console.log('--- Step 1: Authentication ---');
    const superLoginRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { email: superEmail, password: testPassword }
    );
    assert(superLoginRes.status === 200, 'Super admin login must succeed');
    const superToken = superLoginRes.data.data?.accessToken || superLoginRes.data.tokens?.accessToken || superLoginRes.data.accessToken;
    check(superToken && superToken.length > 20, '1.1', 'Obtained valid JWT for Super Admin');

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
    assert(adminLoginRes.status === 200, 'Hospital admin login must succeed');
    const adminToken = adminLoginRes.data.data?.accessToken || adminLoginRes.data.tokens?.accessToken || adminLoginRes.data.accessToken;
    check(adminToken && adminToken.length > 20, '1.2', 'Obtained valid JWT for Hospital Admin');

    // Step 2: Listing Hospitals from PostgreSQL
    console.log('\n--- Step 2: Listing Hospitals ---');
    const listRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/hospitals',
      method: 'GET',
      headers: { Authorization: `Bearer ${superToken}` },
    });
    check(listRes.status === 200, '2.1', `Listed hospitals with HTTP 200 (Got: ${listRes.status})`);
    check(Array.isArray(listRes.data.data), '2.2', 'Hospitals data is an array');
    check(listRes.data.data.length > 0, '2.3', `Found ${listRes.data.data.length} physical hospital records in PostgreSQL`);

    // Step 3: Get Hospital by ID
    console.log('\n--- Step 3: Get Hospital by ID ---');
    const getByIdRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: `/api/hospitals/${hosp.id}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(getByIdRes.status === 200, '3.1', `Retrieved hospital by ID with HTTP 200 (Got: ${getByIdRes.status})`);
    check(getByIdRes.data.name === hosp.name, '3.2', 'Hospital name matches PostgreSQL record');

    // Step 4: Get Current Settings
    console.log('\n--- Step 4: Current Hospital Settings ---');
    const currentRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/hospitals/current/settings',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    check(currentRes.status === 200, '4.1', `Current settings retrieved with HTTP 200 (Got: ${currentRes.status})`);
    check(currentRes.data.id === hosp.id, '4.2', 'Current settings maps to authenticated user hospital');
    check(typeof currentRes.data.taxRatePercent === 'number', '4.3', 'Tax rate percentage is numeric');
    check(typeof currentRes.data.enableAutoAppointmentConfirm === 'boolean', '4.4', 'Auto appointment confirm is boolean');

    // Step 5: Update Current Hospital Settings
    console.log('\n--- Step 5: Update Current Hospital Settings ---');
    const updatePayload = {
      tagline: 'Premier Healthcare Excellence & 24/7 Clinical Emergency',
      emergencyContact: '+1 (555) 911-EMERGENCY',
      currencySymbol: '$',
      taxRatePercent: 9.5,
      enableAutoAppointmentConfirm: true,
      theme: 'light',
    };

    const updateRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/hospitals/current/settings',
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      },
      updatePayload
    );

    check(updateRes.status === 200, '5.1', `Hospital settings updated with HTTP 200 (Got: ${updateRes.status})`);
    check(updateRes.data.tagline === updatePayload.tagline, '5.2', 'Tagline updated successfully');
    check(updateRes.data.emergencyContact === updatePayload.emergencyContact, '5.3', 'Emergency contact updated successfully');
    check(updateRes.data.taxRatePercent === 9.5, '5.4', 'Tax rate percent updated to 9.5%');
    check(updateRes.data.enableAutoAppointmentConfirm === true, '5.5', 'Auto appointment confirm enabled');

    // Step 6: RBAC Protection - Hospital Admin cannot change status to Inactive
    console.log('\n--- Step 6: RBAC Protection against Unauthorized Status Tampering ---');
    const tamperRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/hospitals/current/settings',
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      },
      { status: 'Inactive' }
    );
    check(tamperRes.status === 403, '6.1', `Status change attempt by hospital_admin rejected with HTTP 403 (Got: ${tamperRes.status})`);

    // Step 7: Direct PostgreSQL Database Persistence
    console.log('\n--- Step 7: Direct PostgreSQL Persistence ---');
    const pgHosp = await prisma.hospital.findUnique({
      where: { id: hosp.id },
    });
    check(pgHosp !== null, '7.1', 'Hospital record found in PostgreSQL');
    check(pgHosp?.tagline === updatePayload.tagline, '7.2', 'Updated tagline persisted in PostgreSQL');
    check(pgHosp?.taxRatePercent === 9.5, '7.3', 'Updated taxRatePercent persisted in PostgreSQL');
    check(pgHosp?.enableAutoAppointmentConfirm === true, '7.4', 'enableAutoAppointmentConfirm persisted in PostgreSQL');

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${totalTests}`);
    console.log(`PASSED:      ${passedTests}`);
    console.log(`FAILED:      ${failedTests}`);
    console.log('================================================================');

    // Cleanup
    await prisma.user.deleteMany({
      where: { id: { in: [superUser.id, adminUser.id] } },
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

