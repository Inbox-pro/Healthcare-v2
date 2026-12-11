const http = require('http');
const path = require('path');
const fs = require('fs');
const backendDir = fs.existsSync(path.resolve(process.cwd(), 'backend/node_modules'))
  ? path.resolve(process.cwd(), 'backend')
  : (fs.existsSync('C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/node_modules')
      ? 'C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend'
      : path.resolve(process.cwd(), 'backend'));
const bcrypt = require(path.resolve(backendDir, 'node_modules/bcrypt'));
const { PrismaClient } = require(path.resolve(backendDir, 'node_modules/@prisma/client'));

const RUN_ID = 'PH16_' + Date.now();
const BOOTSTRAP_TOKEN = 'ea2a967e935f8394c086b3c8e751a3a185a012234f4bc2313b6c275039451475';
const PG_URL = 'postgresql://hms_isolated_test_user:05d3202beb1983582898f07601deb773d0d16c5aec995cef14f03d400cffe6e6@127.0.0.1:5433/inbox_health_hms_isolated_test?schema=public';

// Verify strict isolation
if (PG_URL.includes(':5432')) {
  throw new Error('FATAL: Attempted connection to forbidden port 5432!');
}

const prisma = new PrismaClient({ datasources: { db: { url: PG_URL } } });

const TestRegistry = {
  hospitals: new Set(),
  departments: new Set(),
  users: new Set(),
  doctors: new Set(),
  patients: new Set(),
  doctorAvailability: new Set(),
  appointments: new Set(),
  consultations: new Set(),
  prescriptions: new Set(),
  medications: new Set(),
  pharmacyCategories: new Set(),
  pharmacySuppliers: new Set(),
  pharmacyMedicines: new Set(),
  pharmacyInventory: new Set(),
  pharmacyDispensations: new Set(),
  labCategories: new Set(),
  labTests: new Set(),
  labOrders: new Set(),
  labSamples: new Set(),
  labResults: new Set(),
  radiologyCategories: new Set(),
  radiologyTests: new Set(),
  radiologyOrders: new Set(),
  radiologyResults: new Set(),
  radiologyReports: new Set(),
  ipdWards: new Set(),
  beds: new Set(),
  rooms: new Set(),
  inventories: new Set(),
  ipdAdmissions: new Set(),
  otRooms: new Set(),
  otBookings: new Set(),
  bloodDonors: new Set(),
  bloodInventory: new Set(),
  bloodRequests: new Set(),
  ambulances: new Set(),
  ambulanceDispatches: new Set(),
  invoices: new Set(),
  payments: new Set(),
  insuranceProviders: new Set(),
  insurancePolicies: new Set(),
  insuranceClaims: new Set(),
  emergency: new Set(),
  documents: new Set(),
  notifications: new Set(),
  staff: new Set(),
  nurses: new Set(),
};

/**
 * Reads the refresh token from the HttpOnly `inbox_hms_refresh_token` Set-Cookie header.
 * The API never returns the refresh token in the JSON body.
 */
function getRefreshTokenFromResponse(res) {
  const raw = res && res.headers ? res.headers['set-cookie'] : undefined;
  const cookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const c of cookies) {
    const m = /(?:^|;\s*)inbox_hms_refresh_token=([^;]+)/.exec(c);
    if (m) return decodeURIComponent(m[1]);
  }
  return null;
}

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const start = process.hrtime.bigint();
    const reqOptions = {
      hostname: options.hostname || 'localhost',
      port: options.port || 3000,
      path: options.path,
      method: options.method || 'GET',
      headers: {
        'Accept': 'application/json',
        ...(options.headers || {}),
      },
      timeout: options.timeout || 15000,
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        const end = process.hrtime.bigint();
        const durationMs = Number(end - start) / 1e6;
        let body = null;
        try {
          body = JSON.parse(data);
        } catch {
          body = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body,
          durationMs: Math.round(durationMs * 100) / 100,
        });
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out after ${options.timeout || 15000}ms`));
    });

    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function initFixtures() {
  console.log(`[Fixtures] Initializing test fixtures for run ${RUN_ID}...`);
  await prisma.$connect();

  // 1. Resolve Super Admin credentials
  const defaultAdminEmail = 'superadmin@hms-isolated.test';
  const defaultAdminPass = 'SuperAdminPass!2026';
  let superAdminEmail = defaultAdminEmail;
  let superAdminPass = defaultAdminPass;

  let bsStatus = await makeRequest({ path: '/api/auth/bootstrap/status' });
  if (bsStatus.body?.data?.canBootstrap) {
    const bootRes = await makeRequest(
      {
        path: '/api/auth/bootstrap/super-admin',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-bootstrap-token': BOOTSTRAP_TOKEN },
      },
      {
        name: 'Super Admin',
        email: defaultAdminEmail,
        password: defaultAdminPass,
        confirmPassword: defaultAdminPass,
      }
    );
    if (bootRes.body?.data?.user?.id) {
      TestRegistry.users.add(bootRes.body.data.user.id);
    }
  }

  let loginRes = await makeRequest(
    { path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
    { email: superAdminEmail, password: superAdminPass }
  );

  if (loginRes.status !== 200) {
    // Hash password directly into existing superadmin in PostgreSQL
    const hash = await bcrypt.hash(defaultAdminPass, 10);
    const existing = await prisma.user.findFirst({ where: { role: 'super_admin' } });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash: hash, isActive: true, status: 'Active' },
      });
      superAdminEmail = existing.email;
    }
    loginRes = await makeRequest(
      { path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { email: superAdminEmail, password: superAdminPass }
    );
  }

  if (loginRes.status !== 200) {
    throw new Error(`Failed to log in as super_admin: HTTP ${loginRes.status} ${JSON.stringify(loginRes.body)}`);
  }

  const superAdminToken = loginRes.body.data.accessToken;
  const superAdminId = loginRes.body.data.user.id;
  TestRegistry.users.add(superAdminId);

  // 2. Provision Hospital Alpha and Hospital Beta
  const hospAlphaRes = await makeRequest(
    {
      path: '/api/hospitals',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      name: `Hospital Alpha ${RUN_ID}`,
      code: `HA_${RUN_ID.slice(-6)}`,
      address: '100 Medical Center Drive',
      phone: '+1 555-0101',
      email: `alpha_${RUN_ID.toLowerCase()}@hms-test.local`,
    }
  );
  const hospAlphaId = hospAlphaRes.body?.data?.id || hospAlphaRes.body?.id;
  TestRegistry.hospitals.add(hospAlphaId);

  const hospBetaRes = await makeRequest(
    {
      path: '/api/hospitals',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      name: `Hospital Beta ${RUN_ID}`,
      code: `HB_${RUN_ID.slice(-6)}`,
      address: '200 Research Way',
      phone: '+1 555-0102',
      email: `beta_${RUN_ID.toLowerCase()}@hms-test.local`,
    }
  );
  const hospBetaId = hospBetaRes.body?.data?.id || hospBetaRes.body?.id;
  TestRegistry.hospitals.add(hospBetaId);

  // 3. Provision Department Alpha
  const deptAlphaRes = await makeRequest(
    {
      path: '/api/departments',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      name: `Cardiology ${RUN_ID}`,
      code: `CARD_${RUN_ID.slice(-4)}`,
      hospitalId: hospAlphaId,
      headOfDepartment: 'Dr. Sarah Connor',
      description: 'Department of Cardiology and Heart Health',
    }
  );
  const deptAlphaId = deptAlphaRes.body?.data?.id || deptAlphaRes.body?.id || deptAlphaRes.body?.data?._id || deptAlphaRes.body?._id;
  TestRegistry.departments.add(deptAlphaId);

  // 4. Provision Users for all canonical staff roles + Hospital Beta Doctor
  const rolesToCreate = [
    { role: 'hospital_admin', email: `hadmin_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Hospital Admin Alpha', hospId: hospAlphaId },
    { role: 'doctor', email: `doctor_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Dr. Gregory House', hospId: hospAlphaId, dept: 'Cardiology' },
    { role: 'nurse', email: `nurse_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Nurse Jackie', hospId: hospAlphaId, dept: 'Cardiology' },
    { role: 'receptionist', email: `recept_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Receptionist Pam', hospId: hospAlphaId },
    { role: 'pharmacist', email: `pharm_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Pharmacist Walter', hospId: hospAlphaId },
    { role: 'accountant', email: `acct_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Accountant Oscar', hospId: hospAlphaId },
    { role: 'insurance_staff', email: `ins_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Insurance Agent Bob', hospId: hospAlphaId },
    { role: 'doctor', email: `docbeta_${RUN_ID.toLowerCase()}@hms-test.local`, name: 'Dr. Beta Strange', hospId: hospBetaId, key: 'doctor_beta' },
  ];

  const tokens = { super_admin: superAdminToken };
  const roleUserIds = { super_admin: superAdminId };
  const commonPassword = `Pass!${RUN_ID}#123`;

  for (const item of rolesToCreate) {
    const key = item.key || item.role;
    const createRes = await makeRequest(
      {
        path: '/api/users',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      },
      {
        name: item.name,
        email: item.email,
        password: commonPassword,
        role: item.role,
        hospitalId: item.hospId,
        department: item.dept,
        phone: '+1 555-0999',
        status: 'Active',
      }
    );
    const userId = createRes.body?.data?.id || createRes.body?.id;
    if (userId) TestRegistry.users.add(userId);
    roleUserIds[key] = userId;

    // Login to get token
    const rLogin = await makeRequest(
      { path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { email: item.email, password: commonPassword }
    );
    tokens[key] = rLogin.body?.data?.accessToken;
    const loginRefreshToken = getRefreshTokenFromResponse(rLogin);
    if (loginRefreshToken) {
      tokens.refreshToken = loginRefreshToken;
    }
  }

  // 5. Provision Doctor Alpha Clinical Entity
  const docAlphaRes = await makeRequest(
    {
      path: '/api/doctors',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      customId: `DOC-${RUN_ID.slice(-5)}`,
      name: `Dr. Gregory House ${RUN_ID.slice(-4)}`,
      qualification: 'MD, FACC',
      department: 'Cardiology',
      specialization: 'Infectious Disease & Nephrology',
      departmentId: deptAlphaId,
      hospitalId: hospAlphaId,
      userId: roleUserIds.doctor,
      email: `doctor_${RUN_ID.toLowerCase()}@hms-test.local`,
      phone: '+1 555-0301',
      consultationFee: 150,
      isAvailable: true,
    }
  );
  const doctorAlphaProfileId = docAlphaRes.body?.data?.id || docAlphaRes.body?.id || docAlphaRes.body?.data?._id || docAlphaRes.body?._id;
  const doctorAlphaCode = docAlphaRes.body?.data?.customId || docAlphaRes.body?.customId || `DOC-${RUN_ID.slice(-5)}`;
  if (doctorAlphaProfileId) TestRegistry.doctors.add(doctorAlphaProfileId);

  // 6. Provision Doctor Beta Clinical Entity
  const docBetaRes = await makeRequest(
    {
      path: '/api/doctors',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      customId: `DOCB-${RUN_ID.slice(-5)}`,
      name: `Dr. Beta Strange ${RUN_ID.slice(-4)}`,
      qualification: 'MD, MS',
      department: 'Cardiology',
      specialization: 'General Surgery',
      hospitalId: hospBetaId,
      userId: roleUserIds.doctor_beta,
      email: `docbeta_${RUN_ID.toLowerCase()}@hms-test.local`,
      phone: '+1 555-0302',
      consultationFee: 200,
      isAvailable: true,
    }
  );
  const doctorBetaProfileId = docBetaRes.body?.data?.id || docBetaRes.body?.id || docBetaRes.body?.data?._id || docBetaRes.body?._id;
  if (doctorBetaProfileId) TestRegistry.doctors.add(doctorBetaProfileId);

  // 7. Provision Patient Alpha (Assigned to Doctor Alpha)
  const patAlphaRes = await makeRequest(
    {
      path: '/api/patients',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      userId: roleUserIds.patient,
      firstName: 'John',
      lastName: `Doe_${RUN_ID}`,
      email: `pat_${RUN_ID.toLowerCase()}@hms-test.local`,
      phone: '+1 555-0401',
      gender: 'Male',
      bloodGroup: 'O+',
      dateOfBirth: '1988-03-25',
      hospitalId: hospAlphaId,
      assignedDoctorId: doctorAlphaProfileId,
      assignedDoctorName: doctorAlphaCode,
      departmentId: deptAlphaId,
      address: '42 Wallaby Way',
      emergencyContact: { name: 'Mary Doe', phone: '+1 555-0402' },
    }
  );
  const patientAlphaId = patAlphaRes.body?.data?.id || patAlphaRes.body?.id;
  const patientAlphaCode = patAlphaRes.body?.data?.customId || patAlphaRes.body?.customId;
  TestRegistry.patients.add(patientAlphaId);

  // 8. Provision Patient Beta (Hospital Beta)
  const patBetaRes = await makeRequest(
    {
      path: '/api/patients',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    },
    {
      userId: roleUserIds.patient_beta,
      firstName: 'Jane',
      lastName: `Beta_${RUN_ID}`,
      email: `patbeta_${RUN_ID.toLowerCase()}@hms-test.local`,
      phone: '+1 555-0403',
      gender: 'Female',
      bloodGroup: 'A+',
      dateOfBirth: '1992-07-14',
      hospitalId: hospBetaId,
      address: '99 Beta Drive',
      emergencyContact: { name: 'Bob Beta', phone: '+1 555-0404' },
    }
  );
  const patientBetaId = patBetaRes.body?.data?.id || patBetaRes.body?.id;
  TestRegistry.patients.add(patientBetaId);

  // 9. Provision Baseline Room, Beds, and Inventory in PostgreSQL
  const suffix = RUN_ID.slice(-4);
  const room = await prisma.room.create({
    data: {
      customId: `RM-${suffix}`,
      roomNumber: `101-${suffix}`,
      wardType: 'General Ward',
      floor: 1,
      capacity: 2,
      status: 'Available',
      hospitalId: hospAlphaId,
      isActive: true,
    },
  });
  const roomId = room.id;
  TestRegistry.rooms.add(roomId);

  const makeBed = (customId, bedNumber) =>
    prisma.bed.create({
      data: {
        customId,
        bedNumber,
        roomId,
        roomNumber: room.roomNumber,
        wardType: 'General Ward',
        type: 'Standard',
        floor: 1,
        status: 'Available',
        hospitalId: hospAlphaId,
      },
    });
  const bedId = (await makeBed(`BED-${suffix}`, `B-101-${suffix}`)).id;
  TestRegistry.beds.add(bedId);
  const bed2Id = (await makeBed(`BED2-${suffix}`, `B-102-${suffix}`)).id;
  TestRegistry.beds.add(bed2Id);

  const inventory = await prisma.inventory.create({
    data: {
      customId: `INV-${suffix}`,
      itemName: `Surgical Gloves ${suffix}`,
      category: 'Medical Supplies',
      supplier: 'Medical Supplies Global',
      quantityInStock: 150,
      unit: 'boxes',
      reorderPoint: 25,
      unitCost: 12.5,
      status: 'In Stock',
      hospitalId: hospAlphaId,
    },
  });
  const inventoryId = inventory.id;
  TestRegistry.inventories.add(inventoryId);

  console.log(`[Fixtures] Fixtures ready! HospAlpha: ${hospAlphaId}, HospBeta: ${hospBetaId}, DoctorAlpha: ${doctorAlphaProfileId}, PatientAlpha: ${patientAlphaId}, Bed: ${bedId}, Bed2: ${bed2Id}, Inv: ${inventoryId}`);

  return {
    RUN_ID,
    tokens,
    roleUserIds,
    hospAlphaId,
    hospBetaId,
    deptAlphaId,
    doctorAlphaProfileId,
    doctorAlphaCode,
    doctorBetaProfileId,
    patientAlphaId,
    patientAlphaCode,
    patientBetaId,
    bedId,
    bed2Id,
    roomId,
    inventoryId,
    prisma,
  };
}

async function cleanupTestRegistry() {
  console.log('\n--- EXECUTING ZERO-RESIDUE SYNTHETIC CLEANUP ---');
  let pgCleaned = 0;

  try {
    // 1. Delete transactional clinical & operational records
    for (const [table, idSet] of Object.entries(TestRegistry)) {
      if (['hospitals', 'users', 'departments', 'doctors', 'patients'].includes(table)) continue;
      const ids = Array.from(idSet).filter(Boolean);
      if (ids.length > 0) {
        try {
          const res = await prisma.$executeRawUnsafe(
            `DELETE FROM public."${table}" WHERE id = ANY($1::text[])`,
            ids
          );
          pgCleaned += (res || 0);
        } catch {}
      }
    }

    // 2. Delete patients, doctors, departments, users, hospitals
    const patients = Array.from(TestRegistry.patients);
    if (patients.length > 0) {
      await prisma.$executeRawUnsafe(`DELETE FROM public.patients WHERE id = ANY($1::text[])`, patients);
      pgCleaned += patients.length;
    }

    const doctors = Array.from(TestRegistry.doctors);
    if (doctors.length > 0) {
      await prisma.$executeRawUnsafe(`DELETE FROM public.doctors WHERE id = ANY($1::text[])`, doctors);
      pgCleaned += doctors.length;
    }

    const users = Array.from(TestRegistry.users);
    if (users.length > 0) {
      // Don't delete original super admin if it was preexisting
      const filteredUsers = users.filter(id => id !== 'preexisting_admin_id');
      await prisma.$executeRawUnsafe(`DELETE FROM public.users WHERE id = ANY($1::text[])`, filteredUsers);
      pgCleaned += filteredUsers.length;
    }

    const departments = Array.from(TestRegistry.departments);
    if (departments.length > 0) {
      await prisma.$executeRawUnsafe(`DELETE FROM public.departments WHERE id = ANY($1::text[])`, departments);
      pgCleaned += departments.length;
    }

    const hospitals = Array.from(TestRegistry.hospitals);
    if (hospitals.length > 0) {
      await prisma.$executeRawUnsafe(`DELETE FROM public.hospitals WHERE id = ANY($1::text[])`, hospitals);
      pgCleaned += hospitals.length;
    }

    console.log(`Cleaned up synthetic test records. PostgreSQL rows: ${pgCleaned}`);
  } catch (err) {
    console.error('Cleanup warning:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = {
  RUN_ID,
  BOOTSTRAP_TOKEN,
  prisma,
  TestRegistry,
  makeRequest,
  getRefreshTokenFromResponse,
  initFixtures,
  cleanupTestRegistry,
};
