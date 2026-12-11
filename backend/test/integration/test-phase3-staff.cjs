const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../../dist/app.module');
const { UsersService } = require('../../dist/users/users.service');
const { AuthService } = require('../../dist/auth/auth.service');
const { PrismaService } = require('../../dist/database/prisma.service');
const bcrypt = require('bcrypt');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log('PASS: ' + message);
    passCount++;
  } else {
    console.error('FAIL: ' + message);
    failCount++;
  }
}

async function runPhase3Tests() {
  console.log('=== Running Phase 3: Real Staff Account Management Tests ===\n');

  let app;
  try {
    app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const usersService = app.get(UsersService);
    const authService = app.get(AuthService);
    const prisma = app.get(PrismaService);

    // 0. Setup hospital in PostgreSQL
    let hospA = await prisma.hospital.findFirst({ where: { code: 'HOSP-001' } });
    if (!hospA) {
      hospA = await prisma.hospital.create({
        data: {
          id: 'hosp-phase3-a',
          code: 'HOSP-001',
          name: 'Inbox General Hospital',
          address: '100 Healthcare Boulevard',
          phone: '+1 (555) 019-2834',
          email: 'contact@inboxhms.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    let hospB = await prisma.hospital.findFirst({ where: { code: 'HOSP-002' } });
    if (!hospB) {
      hospB = await prisma.hospital.create({
        data: {
          id: 'hosp-phase3-b',
          code: 'HOSP-002',
          name: 'St. Jude Medical Center',
          address: '200 Healing Way',
          phone: '+1 (555) 019-5678',
          email: 'contact@stjude.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    // Super Admin identity
    const superAdminActor = {
      id: 'super-admin-test-actor',
      role: 'super_admin',
      name: 'Dr. System Administrator',
      email: 'sysadmin@inboxhms.org',
    };

    // 1. Super Admin creates Hospital Admin in PostgreSQL
    const hospAdminEmail = `hospadmin.real.${Date.now()}@inboxhms.org`;
    const hospAdminPass = 'HospitalAdminSecret2026!';
    const createdHospAdmin = await usersService.createUser(superAdminActor, {
      name: 'Director Marcus Vance',
      email: hospAdminEmail,
      password: hospAdminPass,
      role: 'hospital_admin',
      hospitalId: hospA.id,
      department: 'Executive Administration',
      phone: '+1 (555) 012-3456',
    });

    assert(createdHospAdmin.email === hospAdminEmail, '1. Super Admin created Hospital Admin with valid email');
    assert(createdHospAdmin.role === 'hospital_admin', '2. Account assigned role = hospital_admin');
    assert(createdHospAdmin.hospitalId === hospA.id, '3. Hospital Admin bound to Hospital A');
    assert(createdHospAdmin.passwordHash === undefined && createdHospAdmin.password === undefined, '4. Password hash NOT leaked in API response');

    // Verify in PostgreSQL table users
    const pgHospAdmin = await prisma.user.findUnique({ where: { email: hospAdminEmail } });
    assert(Boolean(pgHospAdmin), '5. Hospital Admin persisted securely in PostgreSQL users table');
    assert(pgHospAdmin.role === 'hospital_admin', '6. PostgreSQL role is hospital_admin');
    assert(pgHospAdmin.passwordHash !== hospAdminPass, '7. PostgreSQL stores hashed password');
    const isPassValid = await bcrypt.compare(hospAdminPass, pgHospAdmin.passwordHash);
    assert(isPassValid, '8. Bcrypt verifies password against PostgreSQL hash');

    // Hospital Admin actor for subsequent operations
    const hospAdminActor = {
      id: createdHospAdmin.id,
      role: 'hospital_admin',
      hospitalId: hospA.id,
      name: createdHospAdmin.name,
      email: createdHospAdmin.email,
    };

    // 2. Hospital Admin creates Doctor account
    const doctorEmail = `dr.smith.${Date.now()}@inboxhms.org`;
    const doctorPass = 'DoctorSecurePass2026!';
    const createdDoctor = await usersService.createUser(hospAdminActor, {
      name: 'Dr. John Smith',
      email: doctorEmail,
      password: doctorPass,
      role: 'doctor',
      department: 'Cardiology',
      phone: '+1 (555) 013-7890',
    });

    assert(createdDoctor.email === doctorEmail, '9. Hospital Admin created Doctor account');
    assert(createdDoctor.role === 'doctor', '10. Doctor role correctly assigned');
    assert(createdDoctor.hospitalId === hospA.id, '11. Doctor automatically scoped to caller hospital');

    // 3. Hospital Admin creates Nurse account
    const nurseEmail = `nurse.clara.${Date.now()}@inboxhms.org`;
    const nursePass = 'NursePasscode2026!';
    const createdNurse = await usersService.createUser(hospAdminActor, {
      name: 'Nurse Clara Oswald',
      email: nurseEmail,
      password: nursePass,
      role: 'nurse',
      department: 'Intensive Care Unit (ICU)',
      phone: '+1 (555) 014-4321',
    });
    assert(createdNurse.role === 'nurse', '12. Hospital Admin created Nurse account');

    // 4. Hospital Admin creates Pharmacist, Receptionist, Accountant, Insurance Staff
    const pharmacist = await usersService.createUser(hospAdminActor, {
      name: 'Rita Patel',
      email: `pharma.${Date.now()}@inboxhms.org`,
      password: 'PharmacistPass2026!',
      role: 'pharmacist',
      department: 'Pharmacy Dispensary',
    });
    assert(pharmacist.role === 'pharmacist', '13. Pharmacist account successfully created in PostgreSQL');

    // 5. Duplicate email rejection
    let duplicateRejected = false;
    try {
      await usersService.createUser(hospAdminActor, {
        name: 'Imposter Smith',
        email: doctorEmail, // already used
        password: 'SomePassword2026!',
        role: 'doctor',
      });
    } catch (err) {
      if (err.status === 409) duplicateRejected = true;
    }
    assert(duplicateRejected, '14. Duplicate email rejected with 409 Conflict');

    // 6. Role escalation rejection: Hospital Admin attempting to create Super Admin
    let escalateSuperAdminBlocked = false;
    try {
      await usersService.createUser(hospAdminActor, {
        name: 'Fake Super Admin',
        email: `hacker.${Date.now()}@inboxhms.org`,
        password: 'HackerPass2026!',
        role: 'super_admin',
      });
    } catch (err) {
      if (err.status === 403) escalateSuperAdminBlocked = true;
    }
    assert(escalateSuperAdminBlocked, '15. Hospital Admin creating Super Admin rejected with 403 Forbidden');

    // 7. Role escalation rejection: Hospital Admin attempting to create Hospital Admin
    let peerAdminBlocked = false;
    try {
      await usersService.createUser(hospAdminActor, {
        name: 'Peer Admin',
        email: `peer.${Date.now()}@inboxhms.org`,
        password: 'PeerPass2026!',
        role: 'hospital_admin',
      });
    } catch (err) {
      if (err.status === 403) peerAdminBlocked = true;
    }
    assert(peerAdminBlocked, '16. Hospital Admin creating Hospital Admin rejected with 403 Forbidden');

    // 8. Phase 3 constraint: Patient creation blocked in this phase
    let patientBlocked = false;
    try {
      await usersService.createUser(hospAdminActor, {
        name: 'Patient Account',
        email: `patient.${Date.now()}@inboxhms.org`,
        password: 'PatientPass2026!',
        role: 'patient',
      });
    } catch (err) {
      if (err.status === 403) patientBlocked = true;
    }
    assert(patientBlocked, '17. Patient creation blocked in Phase 3 with 403 Forbidden');

    // 9. Hospital isolation: Hospital A Admin cannot create user in Hospital B
    let crossHospCreateBlocked = false;
    try {
      await usersService.createUser(hospAdminActor, {
        name: 'Dr. Cross Hospital',
        email: `cross.${Date.now()}@inboxhms.org`,
        password: 'CrossPass2026!',
        role: 'doctor',
        hospitalId: hospB.id,
      });
    } catch (err) {
      if (err.status === 403) crossHospCreateBlocked = true;
    }
    assert(crossHospCreateBlocked, '18. Cross-hospital user creation blocked with 403 Forbidden');

    // 10. Non-admin staff cannot create users
    const doctorActor = { id: createdDoctor.id, role: 'doctor', hospitalId: hospA.id };
    let doctorCreateBlocked = false;
    try {
      await usersService.createUser(doctorActor, {
        name: 'Dr. Unauthorized Staff',
        email: `unauth.${Date.now()}@inboxhms.org`,
        password: 'UnauthPass2026!',
        role: 'nurse',
      });
    } catch (err) {
      if (err.status === 403) doctorCreateBlocked = true;
    }
    assert(doctorCreateBlocked, '19. Doctor attempting to create staff rejected with 403 Forbidden');

    const patientActor = { id: 'patient-test-id', role: 'patient' };
    let patientCreateBlocked = false;
    try {
      await usersService.createUser(patientActor, {
        name: 'Patient Created Staff',
        email: `patstaff.${Date.now()}@inboxhms.org`,
        password: 'Pass2026!',
        role: 'nurse',
      });
    } catch (err) {
      if (err.status === 403) patientCreateBlocked = true;
    }
    assert(patientCreateBlocked, '20. Patient attempting to create staff rejected with 403 Forbidden');

    // 11. Real Staff Login Verification
    const loginResult = await authService.login({
      email: doctorEmail,
      password: doctorPass,
    });
    assert(Boolean(loginResult.tokens?.accessToken), '21. Created Doctor successfully logged in with valid JWT');
    assert(loginResult.user.role === 'doctor', '22. Login returns Doctor safe user profile');
    assert(loginResult.user.hospitalId === hospA.id, '23. JWT authenticated user scoped to Hospital A');

    // 12. Update Staff Profile in PostgreSQL
    const updatedDoctor = await usersService.updateUser(hospAdminActor, createdDoctor.id, {
      name: 'Dr. John Smith MD, FACC',
      phone: '+1 (555) 999-8888',
      department: 'Advanced Interventional Cardiology',
    });
    assert(updatedDoctor.name === 'Dr. John Smith MD, FACC', '24. Staff name successfully updated in PostgreSQL');
    assert(updatedDoctor.phone === '+1 (555) 999-8888', '25. Staff phone successfully updated in PostgreSQL');

    // Verify in PostgreSQL
    const pgDoctorCheck = await prisma.user.findUnique({ where: { id: createdDoctor.id } });
    assert(pgDoctorCheck.name === 'Dr. John Smith MD, FACC', '26. PostgreSQL reflects updated staff profile');

    // 13. Self-role escalation protection on update
    let selfRoleEscalateBlocked = false;
    try {
      await usersService.updateUser(doctorActor, createdDoctor.id, {
        role: 'super_admin',
      });
    } catch (err) {
      if (err.status === 403) selfRoleEscalateBlocked = true;
    }
    assert(selfRoleEscalateBlocked, '27. Staff self-role escalation rejected with 403 Forbidden');

    // 14. Staff Account Deactivation
    const deactivatedDoc = await usersService.updateUserStatus(hospAdminActor, createdDoctor.id, {
      status: 'Inactive',
      reason: 'Sabbatical Leave',
    });
    assert(deactivatedDoc.status === 'Inactive', '28. Staff status changed to Inactive');
    assert(deactivatedDoc.isActive === false, '29. isActive set to false in PostgreSQL');

    // 15. Inactive staff login MUST fail
    let inactiveLoginBlocked = false;
    try {
      await authService.login({
        email: doctorEmail,
        password: doctorPass,
      });
    } catch (err) {
      if (err.status === 401) inactiveLoginBlocked = true;
    }
    assert(inactiveLoginBlocked, '30. Inactive staff login blocked with 401 Unauthorized');

    // 16. Staff Account Reactivation
    const reactivatedDoc = await usersService.updateUserStatus(hospAdminActor, createdDoctor.id, {
      status: 'Active',
      reason: 'Returned to Active Service',
    });
    assert(reactivatedDoc.status === 'Active', '31. Staff status restored to Active');
    assert(reactivatedDoc.isActive === true, '32. isActive restored to true in PostgreSQL');

    // 17. Active staff can log in again
    const reLoginResult = await authService.login({
      email: doctorEmail,
      password: doctorPass,
    });
    assert(Boolean(reLoginResult.tokens?.accessToken), '33. Reactivated staff logs in successfully');

    // 18. List Staff query from PostgreSQL
    const listResult = await usersService.listUsers(hospAdminActor, {
      role: 'doctor',
    });
    assert(listResult.users.some(u => u.id === createdDoctor.id), '34. listUsers retrieves PostgreSQL staff record');
    assert(listResult.users.every(u => u.hospitalId === hospA.id), '35. listUsers strictly isolates to caller hospital');

    // 19. Search staff by name
    const searchResult = await usersService.listUsers(hospAdminActor, {
      search: 'Clara Oswald',
    });
    assert(searchResult.users.some(u => u.email === nurseEmail), '36. Server-side search finds nurse by name');

    // 20. Audit log entries exist in PostgreSQL
    const auditCount = await prisma.auditLog.count({
      where: { module: 'users' },
    });
    assert(auditCount > 0, '37. Audit logs recorded in PostgreSQL for user management actions');

    console.log(`\nResults: ${passCount} PASSED, ${failCount} FAILED\n`);
  } catch (error) {
    console.error('Test execution error:', error);
  } finally {
    if (app) {
      await app.close();
    }
  }
}

runPhase3Tests();

