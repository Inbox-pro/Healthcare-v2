const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../../dist/app.module');
const { PatientsService } = require('../../dist/patients/patients.service');
const { AuthService } = require('../../dist/auth/auth.service');
const { PrismaService } = require('../../dist/database/prisma.service');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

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

async function runPhase4Tests() {
  console.log('=== Running Phase 4: Patient Registration & Portal Authentication Tests ===\n');

  let app;
  try {
    app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const patientsService = app.get(PatientsService);
    const authService = app.get(AuthService);
    const prisma = app.get(PrismaService);

    const ts = Date.now();
    const email1 = `patient.p4.1.${ts}@testhealth.org`;
    const email2 = `patient.p4.2.${ts}@testhealth.org`;
    const emailPortal = `patient.p4.portal.${ts}@testhealth.org`;

    // 0. Setup test hospital in PostgreSQL
    let hosp = await prisma.hospital.findFirst({ where: { code: 'HOSP-P4' } });
    if (!hosp) {
      hosp = await prisma.hospital.create({
        data: {
          id: 'hosp-phase4-test',
          code: 'HOSP-P4',
          name: 'Phase 4 Memorial Hospital',
          address: '400 Healing Way',
          phone: '+1 (555) 019-9944',
          email: 'contact@phase4hosp.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    // Setup authorized receptionist staff
    let receptionist = await prisma.user.findFirst({ where: { email: 'reception-p4@inboxhms.org' } });
    if (!receptionist) {
      const hash = await bcrypt.hash('StaffSecure123!', 10);
      receptionist = await prisma.user.create({
        data: {
          name: 'Receptionist Sarah',
          email: 'reception-p4@inboxhms.org',
          passwordHash: hash,
          role: 'receptionist',
          hospitalId: hosp.id,
          phone: '+1 (555) 019-1111',
          status: 'Active',
          isActive: true,
        },
      });
    }

    // =========================================================================
    // TEST 1: Authorized staff registers patient in PostgreSQL with demographics
    // =========================================================================
    console.log('--- Test 1: Receptionist registers real patient in PostgreSQL ---');
    const p1Payload = {
      firstName: 'Eleanor',
      lastName: 'Vance',
      dateOfBirth: '1992-04-18',
      gender: 'Female',
      bloodGroup: 'A+',
      phone: '+1 (555) 234-5678',
      email: email1,
      address: '742 Evergreen Terrace',
      city: 'Springfield',
      emergencyContact: {
        name: 'Thomas Vance',
        phone: '+1 (555) 234-9999',
        relationship: 'Spouse',
      },
      allergies: ['Penicillin'],
      chronicConditions: ['Asthma'],
      insuranceProvider: 'BlueCross MediShield',
      insurancePolicyNumber: 'POL-P4-001',
    };

    const p1 = await patientsService.createPatient(receptionist, p1Payload);
    assert(p1 && p1.id, 'Patient created with generated UUID in PostgreSQL');
    assert(p1.customId && p1.customId.startsWith('P'), `Sequential customId auto-assigned: ${p1.customId}`);

    const dbP1 = await prisma.patient.findUnique({ where: { id: p1.id } });
    assert(dbP1 !== null, 'Patient persisted in PostgreSQL patients table');
    assert(dbP1.firstName === 'Eleanor' && dbP1.lastName === 'Vance', 'Demographics stored accurately');
    assert(dbP1.email === email1, 'Email normalized in PostgreSQL');

    // =========================================================================
    // TEST 2: Sequential customId uniqueness across registrations
    // =========================================================================
    console.log('\n--- Test 2: Auto-generated sequential Patient IDs are unique ---');
    const p2Payload = {
      firstName: 'Marcus',
      lastName: 'Brody',
      dateOfBirth: '1985-11-23',
      gender: 'Male',
      bloodGroup: 'O+',
      phone: '+1 (555) 345-6789',
      email: email2,
      address: '124 Conch Street',
      city: 'Bikini Bottom',
      emergencyContact: {
        name: 'Marion Brody',
        phone: '+1 (555) 345-8888',
        relationship: 'Sibling',
      },
    };

    const p2 = await patientsService.createPatient(receptionist, p2Payload);
    assert(p2 && p2.id, 'Second patient created');
    assert(p2.customId !== p1.customId, `Second customId (${p2.customId}) is distinct from first (${p1.customId})`);

    // =========================================================================
    // TEST 3: Duplicate customId rejected with ConflictException (409)
    // =========================================================================
    console.log('\n--- Test 3: Duplicate customId rejected with ConflictException ---');
    let dupIdRejected = false;
    try {
      await patientsService.createPatient(
        receptionist,
        {
          ...p2Payload,
          customId: p1.customId,
          email: `another.dup.${ts}@testhealth.org`,
        },
      );
    } catch (err) {
      if (err.name === 'ConflictException' || (err.status && err.status === 409)) {
        dupIdRejected = true;
      }
    }
    assert(dupIdRejected, 'Rejection of duplicate customId with 409 ConflictException');

    // =========================================================================
    // TEST 4: Patient created WITH portal credentials requested
    // =========================================================================
    console.log('\n--- Test 4: Patient registration with portal credentials ---');
    const portalPayload = {
      firstName: 'Arthur',
      lastName: 'Dent',
      dateOfBirth: '1979-03-11',
      gender: 'Male',
      bloodGroup: 'B+',
      phone: '+1 (555) 456-7890',
      email: emailPortal,
      address: '42 Cottington Lane',
      city: 'London',
      emergencyContact: {
        name: 'Trillian Astra',
        phone: '+1 (555) 456-1111',
        relationship: 'Partner',
      },
      createPortalAccount: true,
      portalPassword: 'PortalPassword123!',
    };

    const pPortal = await patientsService.createPatient(receptionist, portalPayload);
    assert(pPortal && pPortal.id, 'Patient with portal account registered');
    assert(pPortal.portalAccountCreated === true, 'Response flags portalAccountCreated: true');
    assert(!pPortal.passwordHash && !pPortal.password, 'Sensitive passwordHash not leaked in response');

    // Verify user in PostgreSQL users table
    const portalUser = await prisma.user.findUnique({
      where: { email: emailPortal },
    });
    assert(portalUser !== null, 'Portal user account created in PostgreSQL users table');
    assert(portalUser.role === 'patient', "User role is 'patient'");
    assert(portalUser.patientId === pPortal.id, 'User.patientId foreign key matches patient.id');
    assert(portalUser.patientCode === pPortal.customId, 'User.patientCode matches patient.customId');

    const passwordMatches = await bcrypt.compare('PortalPassword123!', portalUser.passwordHash);
    assert(passwordMatches, 'Portal password securely hashed with bcrypt in PostgreSQL');

    // =========================================================================
    // TEST 5: Dedicated portal provisioning for existing patient (POST /api/patients/:id/portal-account)
    // =========================================================================
    console.log('\n--- Test 5: Dedicated portal account provisioning endpoint ---');
    const provisionResult = await patientsService.createPatientPortalAccount(
      receptionist,
      p1.id,
      { password: 'EleanorSecure2026!' },
    );
    assert(provisionResult && provisionResult.success === true, 'Dedicated portal provisioning succeeds');
    assert(provisionResult.email === email1, 'Provisioned email matches patient email');

    const p1User = await prisma.user.findUnique({
      where: { email: email1 },
    });
    assert(p1User !== null, 'Existing patient user record created in PostgreSQL users table');
    assert(p1User.role === 'patient', 'Provisioned role is patient');
    assert(p1User.patientId === p1.id, 'Provisioned user linked to patient ID');
    const p1PassMatch = await bcrypt.compare('EleanorSecure2026!', p1User.passwordHash);
    assert(p1PassMatch, 'Provisioned password bcrypt hash verified');

    // =========================================================================
    // TEST 6: Duplicate portal account creation rejected with ConflictException (409)
    // =========================================================================
    console.log('\n--- Test 6: Duplicate portal account rejected ---');
    let dupPortalRejected = false;
    try {
      await patientsService.createPatientPortalAccount(
        receptionist,
        p1.id,
        { password: 'AnotherPassword123!' },
      );
    } catch (err) {
      if (err.name === 'ConflictException' || (err.status && err.status === 409)) {
        dupPortalRejected = true;
      }
    }
    assert(dupPortalRejected, 'Duplicate portal account rejected with 409 ConflictException');

    // =========================================================================
    // TEST 7: Dedicated portal account validation: missing email or short password
    // =========================================================================
    console.log('\n--- Test 7: Portal account validation constraints ---');
    // Patient without email
    const noEmailPatient = await patientsService.createPatient(
      receptionist,
      {
        firstName: 'No',
        lastName: 'Email',
        dateOfBirth: '2000-01-01',
        gender: 'Male',
        bloodGroup: 'O+',
        phone: '+1 (555) 999-0000',
        address: 'Nowhere',
        emergencyContact: { name: 'Emergency', phone: '+1 (555) 999-0001' },
      },
    );

    let noEmailRejected = false;
    try {
      await patientsService.createPatientPortalAccount(
        receptionist,
        noEmailPatient.id,
        { password: 'ValidPassword123!' },
      );
    } catch (err) {
      if (err.name === 'BadRequestException' || (err.status && err.status === 400)) {
        noEmailRejected = true;
      }
    }
    assert(noEmailRejected, 'Provisioning portal account without email rejected with 400 BadRequestException');

    let shortPassRejected = false;
    try {
      await patientsService.createPatientPortalAccount(
        receptionist,
        p2.id,
        { password: 'short' },
      );
    } catch (err) {
      if (err.name === 'BadRequestException' || (err.status && err.status === 400)) {
        shortPassRejected = true;
      }
    }
    assert(shortPassRejected, 'Password shorter than 8 characters rejected with 400 BadRequestException');

    // =========================================================================
    // TEST 8: Patient role cannot register other patients (RBAC restriction)
    // =========================================================================
    console.log('\n--- Test 8: Patient role cannot create other patient records ---');
    let patientBlockedFromCreating = false;
    try {
      await patientsService.createPatient(
        portalUser, // caller is role: 'patient'
        {
          firstName: 'Illegitimate',
          lastName: 'Patient',
          dateOfBirth: '1990-01-01',
          gender: 'Female',
          bloodGroup: 'A+',
          phone: '+1 (555) 000-1111',
          address: 'Invalid Street',
          emergencyContact: { name: 'None', phone: '+1 (555) 000-2222' },
        },
      );
    } catch (err) {
      if (err.name === 'ForbiddenException' || (err.status && err.status === 403)) {
        patientBlockedFromCreating = true;
      }
    }
    assert(patientBlockedFromCreating, "Role 'patient' blocked from creating patient records (403 ForbiddenException)");

    // =========================================================================
    // TEST 9: Patient portal login via AuthService.login
    // =========================================================================
    console.log('\n--- Test 9: Patient authentication via AuthService.login ---');
    const loginRes = await authService.login({
      email: emailPortal,
      password: 'PortalPassword123!',
    });

    const token = loginRes?.tokens?.accessToken || loginRes?.accessToken;
    assert(Boolean(token), 'Patient login issues valid accessToken');
    assert(loginRes.user && loginRes.user.role === 'patient', 'User role in login response is patient');
    assert(loginRes.user.patientId === pPortal.id, 'User response includes patientId');
    assert(loginRes.user.patientCode === pPortal.customId, 'User response includes patientCode');

    // Decode JWT payload to verify tokens carry patient isolation claims
    const decoded = jwt.decode(token);
    assert(decoded && decoded.role === 'patient', "JWT payload carries role 'patient'");
    assert(decoded.patientId === pPortal.id, 'JWT payload carries patientId claim');
    assert(decoded.patientCode === pPortal.customId, 'JWT payload carries patientCode claim');

    // =========================================================================
    // TEST 10: Horizontal Patient Isolation (Zero Leakage)
    // =========================================================================
    console.log('\n--- Test 10: Horizontal Patient Isolation ---');
    // Patient Arthur Dent (pPortal) attempts to access Eleanor Vance (p1)
    let crossAccessBlocked = false;
    try {
      await patientsService.getPatientById(portalUser, p1.id);
    } catch (err) {
      if (err.name === 'ForbiddenException' || (err.status && err.status === 403)) {
        crossAccessBlocked = true;
      }
    }
    assert(crossAccessBlocked, 'Patient Arthur Dent accessing Eleanor Vance record rejected with 403 Forbidden');

    // Patient Arthur Dent accesses own record -> succeeds
    const selfRecord = await patientsService.getPatientById(portalUser, pPortal.id);
    assert(selfRecord && (selfRecord.id === pPortal.id || selfRecord.customId === pPortal.customId), 'Patient accessing own record succeeds (200 OK)');
    assert(selfRecord.firstName === 'Arthur' && selfRecord.lastName === 'Dent', 'Self record details match accurately');

    // Patient Arthur Dent listing patients -> returns ONLY own record
    const patientList = await patientsService.listPatients(portalUser, {});
    assert(patientList && patientList.data.length === 1, 'Patient list query returns exactly 1 record');
    assert(patientList.data[0].id === pPortal.id, "Returned record is patient's own record");

    // =========================================================================
    // TEST 11: Patient Self-Update Boundary
    // =========================================================================
    console.log('\n--- Test 11: Patient self-update boundary ---');
    // Patient attempts to edit protected clinical fields (allergies, chronicConditions, assignedDoctorId, status)
    let clinicalUpdateBlocked = false;
    try {
      await patientsService.updatePatient(
        portalUser,
        pPortal.id,
        {
          allergies: ['Morphine', 'Sulfa'],
          status: 'Discharged',
        },
      );
    } catch (err) {
      if (err.name === 'ForbiddenException' || (err.status && err.status === 403)) {
        clinicalUpdateBlocked = true;
      }
    }
    assert(clinicalUpdateBlocked, 'Patient attempting to modify clinical fields (allergies, status) rejected with 403 Forbidden');

    // Patient updates contact info (phone, address, city) -> succeeds
    const contactUpdate = await patientsService.updatePatient(
      portalUser,
      pPortal.id,
      {
        phone: '+1 (555) 777-8888',
        address: '42 Galaxy Way, Suite 101',
        city: 'Islington',
      },
    );
    assert(contactUpdate !== null, 'Patient contact update succeeds');

    const updatedPgPatient = await prisma.patient.findUnique({ where: { id: pPortal.id } });
    assert(updatedPgPatient.phone === '+1 (555) 777-8888', 'Updated phone saved to PostgreSQL');
    assert(updatedPgPatient.address === '42 Galaxy Way, Suite 101', 'Updated address saved to PostgreSQL');

    // =========================================================================
    // TEST 12: Inactive/Deactivated Patient Account Login Rejected
    // =========================================================================
    console.log('\n--- Test 12: Inactive/deactivated patient login blocked ---');
    // Update patient status to Discharged, which deactivates portal account
    await patientsService.updatePatientStatus(
      receptionist,
      pPortal.id,
      { status: 'Discharged' },
    );

    let deactivatedLoginRejected = false;
    try {
      await authService.login({
        email: emailPortal,
        password: 'PortalPassword123!',
      });
    } catch (err) {
      if (
        err.name === 'UnauthorizedException' ||
        err.name === 'ForbiddenException' ||
        err.status === 401 ||
        err.status === 403
      ) {
        deactivatedLoginRejected = true;
      }
    }
    assert(deactivatedLoginRejected, 'Deactivated/discharged patient login rejected (401/403)');

    // =========================================================================
    // TEST 13: Audit Logging in PostgreSQL
    // =========================================================================
    console.log('\n--- Test 13: PostgreSQL Audit Logs recorded ---');
    const logs = await prisma.auditLog.findMany({
      where: {
        module: 'patients',
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert(logs.length > 0, `PostgreSQL audit logs recorded (${logs.length} recent entries found)`);
    const createLog = logs.find((l) => l.action === 'CREATE' && l.details.includes('Arthur Dent'));
    assert(Boolean(createLog), 'Audit log contains Arthur Dent creation entry');

    console.log(`\n========================================`);
    console.log(`Phase 4 Patient Tests Finished: ${passCount} PASSED, ${failCount} FAILED`);
    console.log(`========================================\n`);

    if (failCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Unhandled test failure:', err);
    process.exit(1);
  } finally {
    if (app) {
      await app.close();
    }
  }
}

runPhase4Tests();

