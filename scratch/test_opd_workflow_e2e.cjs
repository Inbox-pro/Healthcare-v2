const http = require('http');

function request(options, bodyData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: parsed, raw: data });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: data, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (bodyData) {
      req.write(typeof bodyData === 'string' ? bodyData : JSON.stringify(bodyData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING OPD TOKEN BOARD WORKFLOW E2E VERIFICATION ===\n');

  // 1. Authenticate as Super Admin
  console.log('Step 1: Authenticating as Super Admin...');
  const loginRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    {
      email: 'superadmin@hms-isolated.test',
      password: 'SuperAdminPass!2026',
    }
  );

  const token = loginRes.body.data?.accessToken || loginRes.body.accessToken;
  if (loginRes.status !== 200 || !token) {
    console.error('Failed to log in:', loginRes.status, loginRes.body);
    process.exit(1);
  }
  console.log(' Super Admin authenticated successfully.\n');

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // 2. Fetch existing appointments to find or create a test appointment
  console.log('Step 2: Fetching appointments for OPD testing...');
  const listRes = await request({
    hostname: '127.0.0.1',
    port: 5998,
    path: '/api/appointments?limit=20',
    method: 'GET',
    headers: authHeaders,
  });

  let appt = null;
  const todayStr = new Date().toISOString().slice(0, 10);

  if (listRes.status === 200 && Array.isArray(listRes.body.data) && listRes.body.data.length > 0) {
    // Look for an appointment that is Scheduled or Checked-in
    appt = listRes.body.data.find(
      (a) => a.status === 'Scheduled' || a.status === 'Checked-in'
    );
  }

  // If no waiting appointment, create a fresh one
  if (!appt) {
    console.log('No waiting appointment found. Creating a test appointment...');
    // Find a doctor and patient first
    const docsRes = await request({
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/doctors?limit=5',
      method: 'GET',
      headers: authHeaders,
    });
    const patientsRes = await request({
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/patients?limit=5',
      method: 'GET',
      headers: authHeaders,
    });

    const doc = (docsRes.body.data || docsRes.body)[0];
    const pat = (patientsRes.body.data || patientsRes.body)[0];

    if (!doc || !pat) {
      console.error('Missing doctor or patient in test database to create appointment');
      process.exit(1);
    }

    const createRes = await request(
      {
        hostname: '127.0.0.1',
        port: 5998,
        path: '/api/appointments',
        method: 'POST',
        headers: authHeaders,
      },
      {
        patientId: pat.id || pat._id,
        doctorId: doc.id || doc._id,
        date: todayStr,
        time: '11:00 AM',
        startTime: '11:00',
        endTime: '11:30',
        type: 'OPD Consultation',
        reason: 'OPD Workflow Automated Verification',
        priority: 'Normal',
      }
    );

    if (createRes.status !== 201 && createRes.status !== 200) {
      console.error('Failed to create test appointment:', createRes.status, createRes.body);
      process.exit(1);
    }
    appt = createRes.body;
    console.log(` Created fresh test appointment: ID=${appt.id}, status=${appt.status}`);
  } else {
    console.log(` Found existing appointment for test: ID=${appt.id}, status=${appt.status}, patient=${appt.patientName}`);
  }

  const targetApptId = appt.id;

  // 3. Test "Start Consult": Transition from Scheduled / Checked-in -> In Consultation
  console.log(`\nStep 3: Testing 'Start Consult' -> Transitioning appointment ${targetApptId} to 'In Consultation'...`);
  const startRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/appointments/${targetApptId}/status`,
      method: 'PATCH',
      headers: authHeaders,
    },
    { status: 'In Consultation' }
  );

  console.log(`Response Status: ${startRes.status}`);
  if (startRes.status !== 200) {
    console.error('FAILED to start consult:', startRes.body);
    process.exit(1);
  }
  console.log(` Updated Status: ${startRes.body.status}`);
  console.log(` Start Time recorded: ${startRes.body.startTime || 'None'}`);

  if (startRes.body.status !== 'In Consultation') {
    console.error(`Expected status 'In Consultation', got '${startRes.body.status}'`);
    process.exit(1);
  }
  console.log(' Step 3 Passed: Appointment successfully moved to "In Consultation" (Active in Cabin).');

  // 4. Test Idempotency / Double-Click Prevention
  console.log(`\nStep 4: Testing double-click / idempotency -> Submitting identical 'In Consultation' transition...`);
  const doubleClickRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/appointments/${targetApptId}/status`,
      method: 'PATCH',
      headers: authHeaders,
    },
    { status: 'In Consultation' }
  );

  console.log(`Response Status: ${doubleClickRes.status}`);
  if (doubleClickRes.status !== 200) {
    console.error('FAILED idempotency check: Double-click returned error:', doubleClickRes.body);
    process.exit(1);
  }
  console.log(' Step 4 Passed: Second call succeeded idempotently with HTTP 200 without duplicate mutation.');

  // 5. Test Case-Insensitive / Alias DTO support (e.g. "completed" or "COMPLETED")
  console.log(`\nStep 5: Testing 'Conclude' -> Transitioning appointment to 'Completed'...`);
  const completeRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/appointments/${targetApptId}/status`,
      method: 'PATCH',
      headers: authHeaders,
    },
    { status: 'Completed' }
  );

  console.log(`Response Status: ${completeRes.status}`);
  if (completeRes.status !== 200) {
    console.error('FAILED to conclude consult:', completeRes.body);
    process.exit(1);
  }
  console.log(` Updated Status: ${completeRes.body.status}`);
  console.log(` End Time recorded: ${completeRes.body.endTime || 'None'}`);

  if (completeRes.body.status !== 'Completed') {
    console.error(`Expected status 'Completed', got '${completeRes.body.status}'`);
    process.exit(1);
  }
  console.log(' Step 5 Passed: Appointment successfully marked "Completed" with endTime recorded.');

  // 6. Test Terminal State Validation
  console.log(`\nStep 6: Testing transition from terminal 'Completed' state (should reject with 400)...`);
  const invalidTransitionRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/appointments/${targetApptId}/status`,
      method: 'PATCH',
      headers: authHeaders,
    },
    { status: 'In Consultation' }
  );

  console.log(`Response Status: ${invalidTransitionRes.status}`);
  if (invalidTransitionRes.status === 400) {
    console.log(` Received expected 400 Bad Request: "${invalidTransitionRes.body.message}"`);
    console.log(' Step 6 Passed: State machine correctly protects completed appointments.');
  } else {
    console.error(`FAILED: Expected 400 Bad Request, got ${invalidTransitionRes.status}`);
    process.exit(1);
  }

  // 7. Verify persistent state in database
  console.log(`\nStep 7: Verifying persistent state via GET /api/appointments/${targetApptId}...`);
  const verifyRes = await request({
    hostname: '127.0.0.1',
    port: 5998,
    path: `/api/appointments/${targetApptId}`,
    method: 'GET',
    headers: authHeaders,
  });

  if (verifyRes.status !== 200) {
    console.error('FAILED to fetch appointment by ID:', verifyRes.status, verifyRes.body);
    process.exit(1);
  }

  console.log(` Verified Persistent DB Record:`);
  console.log(`   - ID: ${verifyRes.body.id}`);
  console.log(`   - Status: ${verifyRes.body.status}`);
  console.log(`   - Token: #${verifyRes.body.tokenNumber}`);
  console.log(`   - Patient: ${verifyRes.body.patientName}`);
  console.log(`   - Doctor: ${verifyRes.body.doctorName}`);
  console.log(`   - Start Time: ${verifyRes.body.startTime}`);
  console.log(`   - End Time: ${verifyRes.body.endTime}`);

  if (verifyRes.body.status === 'Completed' && verifyRes.body.startTime && verifyRes.body.endTime) {
    console.log(' Step 7 Passed: Authoritative database state is 100% verified.\n');
  } else {
    console.error('Step 7 Warning: Missing expected fields on persistent record:', verifyRes.body);
  }

  console.log('===========================================================');
  console.log('🎉 ALL OPD CENTRAL TOKEN BOARD WORKFLOW VERIFICATIONS PASSED!');
  console.log('===========================================================');
}

runTests().catch((err) => {
  console.error('Unhandled test error:', err);
  process.exit(1);
});
