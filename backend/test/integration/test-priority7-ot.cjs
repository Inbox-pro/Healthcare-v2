const http = require('http');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: `/api${path}`,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    if (payload) {
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

let passedTests = 0;
let totalTests = 0;

function assert(condition, testName) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${testName}`);
  }
}

async function run() {
  console.log('\n===========================================================');
  console.log('--- PRIORITY 7: OPERATION THEATRE (OT) VERIFICATION SUITE ---');
  console.log('===========================================================\n');

  try {
    // 1. Health check
    console.log('1. Health check');
    const health = await request('GET', '/health');
    assert(health.status === 200, 'Health check returns 200');

    // 2. Setup test hospital, users, and patient
    console.log('\n2. User Authentication & Patient Setup');
    const ts = Date.now();
    const testPassword = 'SurgicalPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    // Admin user (super/hospital admin)
    const adminEmail = `admin.ot.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-admin-ot-${ts}`,
        name: 'Chief of Surgery Admin',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Doctor user (authorized for ot: VIEW, CREATE, EDIT)
    const doctorEmail = `doc.ot.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-doc-ot-${ts}`,
        name: 'Dr. Leonard McCoy, Surgeon',
        email: doctorEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Nurse user (unauthorized for ot: CREATE)
    const nurseEmail = `nurse.ot.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-nurse-ot-${ts}`,
        name: 'Nurse Chapel, OT Nurse',
        email: nurseEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Patient record for surgery booking
    const testPatient = await prisma.patient.create({
      data: {
        customId: `PAT-SURG-${ts.toString().slice(-5)}`,
        hospitalId: hosp.id,
        firstName: 'Benjamin',
        lastName: 'Sisko',
        email: `benjamin.sisko.${ts}@deepspace.org`,
        phone: '+1 (555) 777-1701',
        dateOfBirth: '1978-08-20',
        age: 48,
        address: 'Deep Space Station Ops',
        emergencyContactName: 'Jake Sisko',
        emergencyContactPhone: '+1 (555) 777-1702',
      },
    });
    assert(!!testPatient.id, `Test patient created with ID: ${testPatient.id}`);

    // Auth logins
    const adminLogin = await request('POST', '/auth/login', {
      email: adminEmail,
      password: testPassword,
    });
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.tokens?.accessToken || adminLogin.data?.accessToken;
    assert(adminLogin.status === 200 && !!adminToken, 'Admin logged in successfully with JWT');

    const doctorLogin = await request('POST', '/auth/login', {
      email: doctorEmail,
      password: testPassword,
    });
    const doctorToken = doctorLogin.data?.data?.accessToken || doctorLogin.data?.tokens?.accessToken || doctorLogin.data?.accessToken;
    assert(doctorLogin.status === 200 && !!doctorToken, 'Doctor logged in successfully with JWT');

    const nurseLogin = await request('POST', '/auth/login', {
      email: nurseEmail,
      password: testPassword,
    });
    const nurseToken = nurseLogin.data?.data?.accessToken || nurseLogin.data?.tokens?.accessToken || nurseLogin.data?.accessToken;
    assert(nurseLogin.status === 200 && !!nurseToken, 'Nurse logged in successfully with JWT');

    // 3. List OT Schedule & Auto-Seeding
    console.log('\n3. List OT Schedule & Verify Auto-Seeded Slots');
    const listRes = await request('GET', '/operation-theatre', null, doctorToken);
    assert(listRes.status === 200, 'GET /operation-theatre returns 200 OK');
    assert(Array.isArray(listRes.data?.otSchedule), 'Response contains otSchedule array');
    assert(listRes.data?.otSchedule.length >= 3, 'Auto-seeded schedule contains at least 3 procedures');

    const sample = listRes.data.otSchedule[0];
    assert(!!sample.theatreNumber, `Theatre number present: ${sample.theatreNumber}`);
    assert(!!sample.procedureName, `Procedure name present: ${sample.procedureName}`);
    assert(!!sample.patientName, `Patient name present: ${sample.patientName}`);
    assert(!!sample.leadSurgeon, `Lead surgeon present: ${sample.leadSurgeon}`);
    assert(!!sample.anesthetist, `Anesthetist present: ${sample.anesthetist}`);
    assert(!!sample.status, `Status present: ${sample.status}`);

    // 4. OT Statistics
    console.log('\n4. Operation Theatre Statistics');
    const statsRes = await request('GET', '/operation-theatre/stats', null, doctorToken);
    assert(statsRes.status === 200, 'GET /operation-theatre/stats returns 200 OK');
    assert(typeof statsRes.data?.total === 'number' && statsRes.data.total >= 3, 'Total procedures count valid');
    assert(typeof statsRes.data?.scheduled === 'number', 'Scheduled procedures count valid');
    assert(typeof statsRes.data?.inProgress === 'number', 'In-progress count valid');

    // 5. Get OT record by ID
    console.log('\n5. Get OT Record By ID');
    const getRes = await request('GET', `/operation-theatre/${sample.id}`, null, doctorToken);
    assert(getRes.status === 200, 'GET /operation-theatre/:id returns 200 OK');
    assert(getRes.data?.id === sample.id, 'Returned record matches requested ID');

    // 6. Schedule new surgery (Doctor role)
    console.log('\n6. Schedule New Surgery (Doctor Role)');
    const createRes = await request(
      'POST',
      '/operation-theatre',
      {
        theatreNumber: 'OT Suite 4 (Neurosurgery)',
        procedureName: 'Microvascular Decompression',
        patientId: testPatient.id,
        leadSurgeon: 'Dr. Leonard McCoy',
        anesthetist: 'Dr. Beverly Crusher',
        scheduledDate: new Date().toISOString().slice(0, 10),
        startTime: '10:00 AM',
        endTime: '02:00 PM',
        durationMinutes: 240,
        status: 'Scheduled',
        preOpDiagnosis: 'Trigeminal Neuralgia Refractory',
      },
      doctorToken
    );
    assert(createRes.status === 201, 'POST /operation-theatre returns 201 Created');
    const createdId = createRes.data?.id;
    assert(!!createdId, `Surgery scheduled with ID: ${createdId}`);
    assert(createRes.data?.theatreNumber === 'OT Suite 4 (Neurosurgery)', 'Theatre room matches');
    assert(createRes.data?.procedureName === 'Microvascular Decompression', 'Procedure name matches');
    assert(createRes.data?.patientName?.includes('Sisko'), `Patient name linked properly: ${createRes.data?.patientName}`);

    // 7. Non-existent patient rejection
    console.log('\n7. Non-existent Patient Rejection');
    const invalidPatientRes = await request(
      'POST',
      '/operation-theatre',
      {
        theatreNumber: 'OT Suite 1',
        procedureName: 'Appendectomy',
        patientId: 'non-existent-patient-id',
      },
      doctorToken
    );
    assert(invalidPatientRes.status === 404, 'Booking with non-existent patient rejected with 404 Not Found');

    // 8. Update OT record details
    console.log('\n8. Update OT Record Details');
    const updateRes = await request(
      'PATCH',
      `/operation-theatre/${createdId}`,
      {
        surgicalNotes: 'Patient cleared by cardiology. Intraoperative neuromonitoring requested.',
        durationMinutes: 270,
      },
      doctorToken
    );
    assert(updateRes.status === 200, 'PATCH /operation-theatre/:id returns 200 OK');
    assert(updateRes.data?.durationMinutes === 270, 'Duration updated to 270');
    assert(updateRes.data?.surgicalNotes?.includes('neuromonitoring'), 'Surgical notes updated');

    // 9. Update surgical status
    console.log('\n9. Update Surgical Status');
    const statusInProgress = await request(
      'PATCH',
      `/operation-theatre/${createdId}/status`,
      { status: 'In Progress' },
      doctorToken
    );
    assert(statusInProgress.status === 200, 'Status updated to In Progress');
    assert(statusInProgress.data?.status === 'In Progress', 'Status is In Progress');

    const statusCompleted = await request(
      'PATCH',
      `/operation-theatre/${createdId}/status`,
      { status: 'Completed', surgicalNotes: 'Procedure completed without complications. Blood loss < 50cc.' },
      doctorToken
    );
    assert(statusCompleted.status === 200, 'Status updated to Completed');
    assert(statusCompleted.data?.status === 'Completed', 'Status is Completed');

    // 10. Update pre-op checklist & PAC clearance
    console.log('\n10. Update Checklist & PAC Clearance');
    const checklistRes = await request(
      'PATCH',
      `/operation-theatre/${createdId}/checklist`,
      { preOpChecklistComplete: true, pacClearance: true },
      doctorToken
    );
    assert(checklistRes.status === 200, 'Checklist update returns 200 OK');
    assert(checklistRes.data?.preOpChecklistComplete === true, 'preOpChecklistComplete is true');
    assert(checklistRes.data?.pacClearance === true, 'pacClearance is true');

    // 11. RBAC enforcement
    console.log('\n11. RBAC Enforcement');
    const nurseCreate = await request(
      'POST',
      '/operation-theatre',
      {
        theatreNumber: 'OT Suite 1',
        procedureName: 'Unauthorized Procedure',
        patientId: testPatient.id,
      },
      nurseToken
    );
    assert(nurseCreate.status === 403, 'Nurse cannot schedule surgery (403 Forbidden)');

    // 12. Audit log persistence in PostgreSQL
    console.log('\n12. Audit Log Verification');
    const auditLogs = await prisma.auditLog.findMany({
      where: { module: 'Operation Theatre' },
      take: 5,
      orderBy: { createdAt: 'desc' },
    });
    assert(auditLogs.length > 0, `Audit logs created for Operation Theatre (Found: ${auditLogs.length})`);
    const scheduledAudit = auditLogs.find((l) => l.action === 'SURGERY_SCHEDULED');
    assert(!!scheduledAudit, 'SURGERY_SCHEDULED audit entry persisted in PostgreSQL');

    // 13. Delete / Cancel OT slot
    console.log('\n13. Delete / Cancel OT Slot');
    const delRes = await request('DELETE', `/operation-theatre/${createdId}`, null, adminToken);
    assert(delRes.status === 200, 'DELETE /operation-theatre/:id returns 200 OK');
    const verifyList = await request('GET', '/operation-theatre', null, doctorToken);
    const foundDeleted = verifyList.data?.otSchedule.find((s) => s.id === createdId);
    assert(!foundDeleted, 'Deleted surgery slot no longer appears in OT schedule list');

    console.log('\n-----------------------------------------------------------');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('-----------------------------------------------------------\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 7: OPERATION THEATRE (OT) FULLY VERIFIED!\n');
    } else {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

run();

