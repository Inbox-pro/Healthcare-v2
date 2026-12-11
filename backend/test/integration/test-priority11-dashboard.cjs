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

async function login(email, password) {
  const res = await request('POST', '/auth/login', { email, password });
  return (
    res.data?.data?.accessToken ||
    res.data?.tokens?.accessToken ||
    res.data?.accessToken ||
    null
  );
}

async function run() {
  console.log('\n===============================================================');
  console.log('--- PRIORITY 11: DASHBOARD & KPI ANALYTICS VERIFICATION SUITE ---');
  console.log('===============================================================\n');

  try {
    const ts = Date.now();
    const testPassword = 'DashboardPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    // 1. Setup Test Users
    const adminEmail = `admin.dash.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-admin-dash-${ts}`,
        name: 'Dashboard Administrator',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    const doctorEmail = `doc.dash.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-doc-dash-${ts}`,
        name: 'Dr. Dashboard Viewer',
        email: doctorEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    const adminToken = await login(adminEmail, testPassword);
    const doctorToken = await login(doctorEmail, testPassword);

    assert(!!adminToken, 'Admin user logged in successfully');
    assert(!!doctorToken, 'Doctor user logged in successfully');

    // 2. Comprehensive Operational Stats (GET /dashboard/stats)
    const statsRes = await request('GET', '/dashboard/stats', null, adminToken);
    assert(statsRes.status === 200, 'GET /dashboard/stats returns 200 OK');

    const s = statsRes.data;
    assert(typeof s.totalPatients === 'number', `totalPatients is number (${s.totalPatients})`);
    assert(typeof s.newPatientsToday === 'number', `newPatientsToday is number (${s.newPatientsToday})`);
    assert(typeof s.totalDoctors === 'number', `totalDoctors is number (${s.totalDoctors})`);
    assert(typeof s.availableDoctors === 'number', `availableDoctors is number (${s.availableDoctors})`);
    assert(typeof s.totalAppointments === 'number', `totalAppointments is number (${s.totalAppointments})`);
    assert(typeof s.todayAppointments === 'number', `todayAppointments is number (${s.todayAppointments})`);
    assert(typeof s.todayCompleted === 'number', `todayCompleted is number (${s.todayCompleted})`);
    assert(typeof s.statusBreakdown === 'object', 'statusBreakdown object returned');
    assert(typeof s.statusBreakdown.Scheduled === 'number', 'statusBreakdown.Scheduled is number');
    assert(typeof s.statusBreakdown.Completed === 'number', 'statusBreakdown.Completed is number');

    // Verify Newly Added Rich KPIs
    assert(typeof s.bedOccupancyRate === 'number', `bedOccupancyRate is number (${s.bedOccupancyRate}%)`);
    assert(typeof s.occupiedBeds === 'number', `occupiedBeds is number (${s.occupiedBeds})`);
    assert(typeof s.totalBeds === 'number', `totalBeds is number (${s.totalBeds})`);
    assert(typeof s.activeAdmissions === 'number', `activeAdmissions is number (${s.activeAdmissions})`);
    assert(typeof s.criticalER === 'number', `criticalER is number (${s.criticalER})`);
    assert(typeof s.pendingLabs === 'number', `pendingLabs is number (${s.pendingLabs})`);
    assert(typeof s.totalRevenue === 'number', `totalRevenue is number ($${s.totalRevenue})`);
    assert(typeof s.totalOutstanding === 'number', `totalOutstanding is number ($${s.totalOutstanding})`);
    assert(typeof s.availableAmbulances === 'number', `availableAmbulances is number (${s.availableAmbulances})`);
    assert(typeof s.bloodStockUnits === 'number', `bloodStockUnits is number (${s.bloodStockUnits} units)`);

    // 3. Weekly Trend (GET /dashboard/weekly-trend)
    const trendRes = await request('GET', '/dashboard/weekly-trend', null, adminToken);
    assert(trendRes.status === 200, 'GET /dashboard/weekly-trend returns 200 OK');
    assert(Array.isArray(trendRes.data), 'Weekly trend is an array');
    assert(trendRes.data.length === 7, `Weekly trend returns exactly 7 days (${trendRes.data.length})`);

    const sampleDay = trendRes.data[trendRes.data.length - 1];
    assert(sampleDay.day === 'Today', `Final day label is 'Today' (${sampleDay.day})`);
    assert(!!sampleDay.date, `Date is present (${sampleDay.date})`);
    assert(typeof sampleDay.registrations === 'number', `Registrations is number (${sampleDay.registrations})`);
    assert(typeof sampleDay.appointments === 'number', `Appointments is number (${sampleDay.appointments})`);
    assert(typeof sampleDay.emergency === 'number', `Emergency is number (${sampleDay.emergency})`);

    // 4. Department Statistics (GET /dashboard/department-stats)
    const deptRes = await request('GET', '/dashboard/department-stats', null, adminToken);
    assert(deptRes.status === 200, 'GET /dashboard/department-stats returns 200 OK');
    assert(Array.isArray(deptRes.data), 'Department stats is an array');

    if (deptRes.data.length > 0) {
      const deptSample = deptRes.data[0];
      assert(!!deptSample.id, `Department ID present (${deptSample.id})`);
      assert(!!deptSample.name, `Department name present (${deptSample.name})`);
      assert(typeof deptSample.activePatientsCount === 'number', `activePatientsCount is number (${deptSample.activePatientsCount})`);
      assert(typeof deptSample.doctorsCount === 'number', `doctorsCount is number (${deptSample.doctorsCount})`);
    } else {
      console.log('  ℹ️ No active departments configured for this hospital in PostgreSQL');
    }

    // 5. Doctor Role Access Check
    const docStatsRes = await request('GET', '/dashboard/stats', null, doctorToken);
    assert(docStatsRes.status === 200, 'Doctor can view dashboard stats (RBAC permitted)');

    const docTrendRes = await request('GET', '/dashboard/weekly-trend', null, doctorToken);
    assert(docTrendRes.status === 200, 'Doctor can view weekly trend (RBAC permitted)');

    console.log('\n===============================================================');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('===============================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 11: DASHBOARD & KPI ANALYTICS FULLY VERIFIED!');
      process.exit(0);
    } else {
      console.error('❌ Some tests failed');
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

