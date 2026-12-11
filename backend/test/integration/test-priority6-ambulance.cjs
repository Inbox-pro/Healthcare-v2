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
  console.log('\n======================================================');
  console.log('--- PRIORITY 6: AMBULANCE MANAGEMENT VERIFICATION SUITE ---');
  console.log('======================================================\n');

  try {
    // 1. Health check
    console.log('1. Health check');
    const health = await request('GET', '/health');
    assert(health.status === 200, 'Health check returns 200');

    // 2. Setup test hospital and users
    console.log('\n2. User Authentication & Multi-Tenant Setup');
    const ts = Date.now();
    const testPassword = 'AmbulancePass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    const adminEmail = `admin.amb.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-admin-amb-${ts}`,
        name: 'Ambulance Fleet Director',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    const doctorEmail = `doc.amb.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-doc-amb-${ts}`,
        name: 'Doctor Ambulance Viewer',
        email: doctorEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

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

    // 3. List ambulances & verify auto-seeded fleet
    console.log('\n3. List Ambulances & Verify Auto-Seeded Fleet');
    const listRes = await request('GET', '/ambulances', null, adminToken);
    assert(listRes.status === 200, 'GET /ambulances returns 200 OK');
    assert(Array.isArray(listRes.data?.ambulances), 'Response contains ambulances array');
    assert(listRes.data?.ambulances.length >= 4, 'Auto-seeded fleet contains at least 4 ambulances');

    const sample = listRes.data.ambulances[0];
    assert(!!sample.vehicleNumber, `Vehicle number present: ${sample.vehicleNumber}`);
    assert(!!sample.driverName, `Driver name present: ${sample.driverName}`);
    assert(!!sample.driverPhone, `Driver phone present: ${sample.driverPhone}`);
    assert(!!sample.paramedicName, `Paramedic name present: ${sample.paramedicName}`);
    assert(!!sample.status, `Status present: ${sample.status}`);
    assert(!!sample.currentLocation, `Location present: ${sample.currentLocation}`);
    assert(!!sample.equipmentLevel, `Equipment level present: ${sample.equipmentLevel}`);

    // 4. Ambulance Fleet Stats
    console.log('\n4. Ambulance Fleet Stats');
    const statsRes = await request('GET', '/ambulances/stats', null, adminToken);
    assert(statsRes.status === 200, 'GET /ambulances/stats returns 200 OK');
    assert(typeof statsRes.data?.total === 'number' && statsRes.data.total >= 4, 'Total ambulances >= 4');
    assert(typeof statsRes.data?.available === 'number', 'Available ambulances count present');
    assert(typeof statsRes.data?.onTrip === 'number', 'On Trip ambulances count present');

    // 5. Get ambulance by ID
    console.log('\n5. Get Ambulance By ID');
    const getRes = await request('GET', `/ambulances/${sample.id}`, null, adminToken);
    assert(getRes.status === 200, 'GET /ambulances/:id returns 200 OK');
    assert(getRes.data?.id === sample.id, 'Returned ambulance matches requested ID');

    // 6. Create new ambulance unit
    console.log('\n6. Create New Ambulance Unit');
    const testVehNum = `MED-EMG-TEST-${Date.now().toString().slice(-4)}`;
    const createRes = await request(
      'POST',
      '/ambulances',
      {
        vehicleNumber: testVehNum,
        driverName: 'Robert Vance',
        driverPhone: '+1 (555) 301-9999',
        paramedicName: 'Phyllis Lapin, EMT-P',
        equipmentLevel: 'Advanced Cardiac Life Support (ACLS)',
        currentLocation: 'Hospital Bay #5',
        status: 'Available',
      },
      adminToken
    );
    assert(createRes.status === 201, 'POST /ambulances returns 201 Created');
    const createdId = createRes.data?.id;
    assert(!!createdId, `Ambulance created with ID: ${createdId}`);
    assert(createRes.data?.vehicleNumber === testVehNum, 'Vehicle number matches');
    assert(createRes.data?.paramedicName === 'Phyllis Lapin, EMT-P', 'Paramedic name matches');

    // 7. Duplicate vehicle number protection
    console.log('\n7. Duplicate Vehicle Number Protection');
    const dupRes = await request(
      'POST',
      '/ambulances',
      {
        vehicleNumber: testVehNum,
        driverName: 'Clone Driver',
        driverPhone: '+1-000-0000',
      },
      adminToken
    );
    assert(dupRes.status === 409, 'Duplicate vehicle number rejected with 409 Conflict');

    // 8. Update ambulance details
    console.log('\n8. Update Ambulance Details');
    const updateRes = await request(
      'PATCH',
      `/ambulances/${createdId}`,
      {
        driverPhone: '+1 (555) 301-8888',
        currentLocation: 'Staging Area Alpha',
      },
      adminToken
    );
    assert(updateRes.status === 200, 'PATCH /ambulances/:id returns 200 OK');
    assert(updateRes.data?.driverPhone === '+1 (555) 301-8888', 'Driver phone updated');
    assert(updateRes.data?.currentLocation === 'Staging Area Alpha', 'Location updated');

    // 9. Status transition & Maintenance dispatch guard
    console.log('\n9. Status Transition & Maintenance Dispatch Guard');
    const maintRes = await request(
      'PATCH',
      `/ambulances/${createdId}/status`,
      { status: 'Maintenance', location: 'Garage Bay 2' },
      adminToken
    );
    assert(maintRes.status === 200, 'Status updated to Maintenance');
    assert(maintRes.data?.status === 'Maintenance', 'Status is Maintenance');

    const invalidDispatch = await request(
      'POST',
      `/ambulances/${createdId}/dispatch`,
      {
        destination: 'North City Highway Mile 8',
      },
      adminToken
    );
    assert(invalidDispatch.status === 400, 'Dispatching ambulance in Maintenance rejected with 400 Bad Request');

    // 10. Successful Ambulance Dispatch
    console.log('\n10. Successful Ambulance Dispatch');
    await request('PATCH', `/ambulances/${createdId}/status`, { status: 'Available' }, adminToken);
    const dispatchRes = await request(
      'POST',
      `/ambulances/${createdId}/dispatch`,
      {
        destination: 'North City Highway Mile 8',
        patientName: 'Jane Smith',
        emergencyId: 'EMG-8812',
        notes: 'Priority 1 cardiac transfer',
      },
      adminToken
    );
    assert(dispatchRes.status === 201 || dispatchRes.status === 200, 'POST /ambulances/:id/dispatch succeeds');
    assert(dispatchRes.data?.ambulance?.status === 'Emergency Dispatched', 'Ambulance status is Emergency Dispatched');
    assert(dispatchRes.data?.ambulance?.currentLocation === 'North City Highway Mile 8', 'Location updated to destination');
    assert(!!dispatchRes.data?.dispatchDetails, 'Dispatch details returned');

    // 11. RBAC enforcement
    console.log('\n11. RBAC Enforcement');
    const doctorCreate = await request(
      'POST',
      '/ambulances',
      {
        vehicleNumber: `MED-DOC-${Date.now().toString().slice(-4)}`,
        driverName: 'Doctor Driver',
        driverPhone: '+1-000-0000',
      },
      doctorToken
    );
    assert(doctorCreate.status === 403, 'Doctor cannot create ambulance (403 Forbidden)');

    // 12. Audit Log Verification
    console.log('\n12. Audit Log Verification');
    const auditLogs = await prisma.auditLog.findMany({
      where: { module: 'Ambulance' },
      take: 5,
      orderBy: { createdAt: 'desc' },
    });
    assert(auditLogs.length > 0, `Audit logs created for Ambulance operations (Found: ${auditLogs.length})`);
    const dispatchedAudit = auditLogs.find((l) => l.action === 'AMBULANCE_DISPATCHED');
    assert(!!dispatchedAudit, 'AMBULANCE_DISPATCHED audit entry persisted in PostgreSQL');

    // 13. Delete / Deactivate ambulance
    console.log('\n13. Delete / Deactivate Ambulance');
    const delRes = await request('DELETE', `/ambulances/${createdId}`, null, adminToken);
    assert(delRes.status === 200, 'DELETE /ambulances/:id returns 200 OK');
    const verifyList = await request('GET', '/ambulances', null, adminToken);
    const foundDeleted = verifyList.data?.ambulances.find((a) => a.id === createdId);
    assert(!foundDeleted, 'Deactivated ambulance no longer in active fleet list');

    console.log('\n------------------------------------------------------');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('------------------------------------------------------\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 6: AMBULANCE MANAGEMENT FULLY VERIFIED!\n');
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
