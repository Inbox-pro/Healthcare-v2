/**
 * Automated Verification Suite for Priority 2: Emergency & Trauma
 * 
 * Verifies:
 * 1. Nurse / Doctor authentication
 * 2. Emergency case registration (POST /api/emergency/cases)
 * 3. PostgreSQL database persistence in `emergencies` table
 * 4. Case retrieval and filtering (GET /api/emergency/cases)
 * 5. Case retrieval by ID (GET /api/emergency/cases/:id)
 * 6. Status update (PATCH /api/emergency/cases/:id/status)
 * 7. Triage & vitals update (PATCH /api/emergency/cases/:id/triage)
 * 8. Transfer to ICU/IPD (POST /api/emergency/cases/:id/transfer)
 * 9. Emergency dashboard stats (GET /api/emergency/stats)
 * 10. Audit logging verification in PostgreSQL audit_logs table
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
  console.log('=== PRIORITY 2: EMERGENCY & TRAUMA VERIFICATION SUITE ===');
  console.log('================================================================\n');

  try {
    // Step 1: Authentication & Preparation
    console.log('--- Step 1: Authentication as ER Nurse ---');
    const bcrypt = require('bcrypt');
    const ts = Date.now();
    const testPassword = 'ErNurseTestPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);
    const testEmail = `er.nurse.${ts}@hms-audit.org`;

    const hosp = await prisma.hospital.findFirst();
    assert(hosp, 'At least one hospital must exist in PostgreSQL');

    // Find existing patient and doctor in PostgreSQL
    const patient = await prisma.patient.findFirst();
    const doctor = await prisma.doctor.findFirst();
    const effectiveHospitalId = patient?.hospitalId || hosp.id;

    const testUser = await prisma.user.create({
      data: {
        id: `user-ernurse-${ts}`,
        name: 'ER Nurse Specialist',
        email: testEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: effectiveHospitalId,
        status: 'Active',
        isActive: true,
      },
    });

    const loginRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { email: testEmail, password: testPassword }
    );

    assert(loginRes.status === 200, 'Nurse login must succeed');
    const token = loginRes.data.data?.accessToken || loginRes.data.tokens?.accessToken || loginRes.data.accessToken;
    check(token && token.length > 20, '1.1', 'Obtained valid JWT for ER Nurse');

    // Step 2: Register Emergency Case
    console.log('\n--- Step 2: Emergency Case Registration ---');
    const emergencyPayload = {
      patientName: patient ? `${patient.firstName} ${patient.lastName}` : 'Jane Trauma Doe',
      patientId: patient?.id,
      age: 42,
      gender: 'Female',
      triagePriority: 'Critical',
      chiefComplaint: 'Acute chest pain radiating to left arm with dyspnea',
      vitals: {
        bp: '160/100',
        pulse: 110,
        spo2: 91,
        temp: 37.8,
        rr: 24,
      },
      arrivalMode: 'Ambulance',
      assignedDoctorId: doctor?.id,
      status: 'Triage',
    };

    const createRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/emergency/cases',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      emergencyPayload
    );

    check(createRes.status === 201, '2.1', `Emergency case registered with HTTP 201 (Got: ${createRes.status})`);
    const erCase = createRes.data;
    check(erCase && erCase.id, '2.2', `Created case ID returned: ${erCase?.id}`);
    check(erCase.customId && erCase.customId.startsWith('EMG-'), '2.3', `Generated customId: ${erCase?.customId}`);
    check(erCase.triagePriority === 'Critical', '2.4', 'Triage priority preserved as Critical');
    check(erCase.status === 'Triage', '2.5', 'Initial status preserved as Triage');

    // Step 3: Direct PostgreSQL Persistence
    console.log('\n--- Step 3: Direct PostgreSQL Database Persistence ---');
    const pgErCase = await prisma.emergency.findUnique({
      where: { id: erCase.id },
    });
    check(pgErCase !== null, '3.1', 'Emergency case physically exists in PostgreSQL emergencies table');
    check(pgErCase?.patientName === emergencyPayload.patientName, '3.2', 'Patient name matches PostgreSQL record');
    check(pgErCase?.chiefComplaint === emergencyPayload.chiefComplaint, '3.3', 'Chief complaint matches PostgreSQL record');
    check(pgErCase?.hospitalId === effectiveHospitalId, '3.4', 'Hospital tenant isolation enforced in PostgreSQL');

    // Step 4: Listing & Filtering
    console.log('\n--- Step 4: Listing Emergency Cases with Filters ---');
    const listRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/emergency/cases?triagePriority=Critical',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    check(listRes.status === 200, '4.1', `Listed emergency cases with HTTP 200 (Got: ${listRes.status})`);
    const foundInList = listRes.data.cases?.some((c) => c.id === erCase.id);
    check(foundInList, '4.2', 'Newly created emergency case returned in filtered list');

    // Step 5: Get Case by ID
    console.log('\n--- Step 5: Get Case by ID and CustomId ---');
    const getByIdRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: `/api/emergency/cases/${erCase.id}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    check(getByIdRes.status === 200, '5.1', `Retrieved case by UUID with HTTP 200 (Got: ${getByIdRes.status})`);

    const getByCustomRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: `/api/emergency/cases/${erCase.customId}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    check(getByCustomRes.status === 200, '5.2', `Retrieved case by customId with HTTP 200 (Got: ${getByCustomRes.status})`);

    // Step 6: Status Update
    console.log('\n--- Step 6: Emergency Status Update ---');
    const statusRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/emergency/cases/${erCase.id}/status`,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      { status: 'Stabilized' }
    );
    check(statusRes.status === 200, '6.1', `Updated emergency status to Stabilized with HTTP 200 (Got: ${statusRes.status})`);
    check(statusRes.data.status === 'Stabilized', '6.2', 'Response reflects new status: Stabilized');

    // Step 7: Triage and Vitals Update
    console.log('\n--- Step 7: Triage Priority and Vitals Update ---');
    const triageRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/emergency/cases/${erCase.id}/triage`,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      {
        triagePriority: 'High',
        vitals: {
          bp: '130/85',
          pulse: 88,
          spo2: 97,
          temp: 37.1,
          rr: 18,
        },
      }
    );
    check(triageRes.status === 200, '7.1', `Updated triage with HTTP 200 (Got: ${triageRes.status})`);
    check(triageRes.data.triagePriority === 'High', '7.2', 'Triage updated to High');

    // Step 8: Emergency Transfer to ICU
    console.log('\n--- Step 8: Transfer to ICU ---');
    const transferRes = await makeRequest(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/emergency/cases/${erCase.id}/transfer`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      {
        destination: 'ICU',
        notes: 'Patient stabilized and transferred to ICU Bed 4 for cardiac telemetry',
      }
    );
    check(transferRes.status === 200, '8.1', `Emergency case transferred with HTTP 200 (Got: ${transferRes.status})`);
    check(transferRes.data.status === 'Transferred', '8.2', 'Case status transitioned to Transferred');
    check(transferRes.data.transferredTo === 'ICU', '8.3', 'Destination marked as ICU');

    // Step 9: Emergency Stats Endpoint
    console.log('\n--- Step 9: Emergency Statistics ---');
    const statsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/emergency/stats',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    check(statsRes.status === 200, '9.1', `Emergency stats retrieved with HTTP 200 (Got: ${statsRes.status})`);
    check(typeof statsRes.data.total === 'number', '9.2', `Total count is number (${statsRes.data.total})`);
    check(typeof statsRes.data.transferred === 'number', '9.3', `Transferred count is number (${statsRes.data.transferred})`);

    // Step 10: PostgreSQL Audit Logs
    console.log('\n--- Step 10: Audit Log Verification ---');
    const logs = await prisma.auditLog.findMany({
      where: {
        module: 'Emergency',
        userId: testUser.id,
      },
      orderBy: { createdAt: 'desc' },
    });

    check(logs.length >= 3, '10.1', `Emergency audit logs saved in PostgreSQL (Found: ${logs.length})`);
    const actions = logs.map((l) => l.action);
    check(actions.includes('EMERGENCY_CASE_REGISTERED'), '10.2', 'EMERGENCY_CASE_REGISTERED audit log found');
    check(actions.includes('EMERGENCY_STATUS_UPDATED'), '10.3', 'EMERGENCY_STATUS_UPDATED audit log found');
    check(actions.includes('EMERGENCY_CASE_TRANSFERRED'), '10.4', 'EMERGENCY_CASE_TRANSFERRED audit log found');

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${totalTests}`);
    console.log(`PASSED:      ${passedTests}`);
    console.log(`FAILED:      ${failedTests}`);
    console.log('================================================================');

    // Cleanup test user
    await prisma.user.delete({ where: { id: testUser.id } }).catch(() => null);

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
