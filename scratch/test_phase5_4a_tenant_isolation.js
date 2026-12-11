/**
 * PHASE 5.4A — TENANT ISOLATION NEGATIVE TEST SUITE
 * 
 * Verifies cross-hospital boundary enforcement across:
 * - Ambulance service
 * - Documents service
 * - Insurance service
 * - Appointments service
 * 
 * Asserts negative tests: reads, writes, updates, deletes with unauthorized tenant/resource IDs.
 */

const assert = require('assert');
const path = require('path');

const nodePath = path.resolve(process.cwd(), 'backend/node_modules');
process.env.NODE_PATH = nodePath;
require('module').Module._initPaths();

async function runTenantIsolationSuite() {
  console.log('=== RUNNING PHASE 5.4A TENANT ISOLATION TEST SUITE ===');
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  // Set up mock users and tenants
  const hospA_id = 'hosp_test_alpha_01';
  const hospB_id = 'hosp_test_beta_02';

  const staffHospA = {
    id: 'user_staff_alpha_01',
    role: 'hospital_admin',
    hospitalId: hospA_id,
    name: 'Admin Alpha',
    email: 'admin.alpha@hosp-a.test',
  };

  const staffHospB = {
    id: 'user_staff_beta_02',
    role: 'hospital_admin',
    hospitalId: hospB_id,
    name: 'Admin Beta',
    email: 'admin.beta@hosp-b.test',
  };

  const patientHospA = {
    id: 'user_pat_alpha_01',
    role: 'patient',
    hospitalId: hospA_id,
    patientId: 'patient_alpha_01',
    name: 'Patient Alpha',
    email: 'patient.alpha@test.com',
  };

  const superAdmin = {
    id: 'user_super_01',
    role: 'super_admin',
    hospitalId: undefined,
    name: 'Super Admin',
    email: 'super@inboxhms.org',
  };

  // We can test the services directly via Nest context or instantiate them with mock dependencies
  const { AmbulanceService } = require(path.resolve(process.cwd(), 'backend/dist/ambulance/ambulance.service.js'));
  const { DocumentsService } = require(path.resolve(process.cwd(), 'backend/dist/documents/documents.service.js'));
  const { InsuranceService } = require(path.resolve(process.cwd(), 'backend/dist/insurance/insurance.service.js'));
  const { AppointmentsService } = require(path.resolve(process.cwd(), 'backend/dist/appointments/appointments.service.js'));

  // Create mock PrismaService
  const mockPrisma = {
    ambulance: {
      findUnique: async () => null,
      findFirst: async ({ where }) => {
        // Return an ambulance belonging to Hospital B
        return {
          id: 'amb_beta_01',
          customId: 'AMB-B01',
          vehicleNumber: 'AMB-BETA-999',
          hospitalId: hospB_id,
          driverName: 'Driver B',
          driverPhone: '+1-555-0002',
          model: 'PARAMEDIC:EMT B',
          type: 'Basic Life Support',
          currentLocation: 'Bay B',
          status: 'Available',
          isActive: true,
        };
      },
      create: async ({ data }) => ({ id: 'amb_created_01', ...data }),
      update: async ({ where, data }) => ({ id: where.id, ...data }),
    },
    patient: {
      findFirst: async ({ where }) => {
        // Return a patient belonging to Hospital B
        return {
          id: 'pat_beta_01',
          customId: 'PAT-B01',
          firstName: 'Bob',
          lastName: 'Beta',
          hospitalId: hospB_id,
          isActive: true,
        };
      },
      findUnique: async () => null,
      create: async ({ data }) => ({ id: 'pat_created_01', ...data }),
    },
    doctor: {
      findFirst: async ({ where }) => ({
        id: 'doc_beta_01',
        customId: 'DOC-B01',
        firstName: 'Dr. Beta',
        lastName: 'Specialist',
        hospitalId: hospB_id,
        isActive: true,
      }),
    },
    hospitalDocumentMeta: {
      findFirst: async ({ where }) => ({
        id: 'doc_beta_01',
        customId: 'DOC-B01',
        title: 'Beta Lab Report',
        hospitalId: hospB_id,
        patientId: 'pat_beta_01',
        documentType: 'Lab Report',
        fileUrl: '/uploads/beta.pdf',
        fileSize: 1048576,
        uploadedAt: new Date(),
        uploadedBy: 'Beta Staff',
      }),
      create: async ({ data }) => ({ id: 'doc_created_01', ...data, uploadedAt: new Date() }),
      delete: async ({ where }) => ({ id: where.id }),
    },
    insuranceClaim: {
      findFirst: async ({ where }) => ({
        id: 'clm_beta_01',
        customId: 'CLM-B01',
        claimNumber: 'CLM-BETA-100',
        hospitalId: hospB_id,
        patientId: 'pat_beta_01',
        patientName: 'Bob Beta',
        insuranceProvider: 'HealthCorp',
        policyNumber: 'POL-123',
        claimAmount: 5000,
        approvedAmount: 0,
        submissionDate: '2026-10-15',
        status: 'Submitted',
      }),
      create: async ({ data }) => ({ id: 'clm_created_01', ...data, claimNumber: 'CLM-TPA-999' }),
      update: async ({ where, data }) => ({ id: where.id, ...data }),
    },
    appointment: {
      findFirst: async () => null,
      create: async ({ data }) => ({ id: 'apt_created_01', ...data }),
    },
    auditLog: {
      create: async () => ({ id: 'log_01' }),
    },
  };

  const ambulanceService = new AmbulanceService(mockPrisma, null);
  const documentsService = new DocumentsService(mockPrisma, null);
  const insuranceService = new InsuranceService(mockPrisma, null);
  const appointmentsService = new AppointmentsService(mockPrisma, null, null);

  // 1. AMBULANCE NEGATIVE TESTS
  await asyncTest('Ambulance: Staff in Hospital A cannot create ambulance in Hospital B', async () => {
    let thrown = false;
    try {
      await ambulanceService.createAmbulance(staffHospA, {
        vehicleNumber: 'AMB-TEST-X',
        driverName: 'Test Driver',
        driverPhone: '+1-555-9999',
        hospitalId: hospB_id, // Spoofed target hospital
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Cannot create ambulance for another hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-hospital ambulance creation');
  });

  await asyncTest('Ambulance: Staff in Hospital A cannot access ambulance in Hospital B by ID', async () => {
    let thrown = false;
    try {
      await ambulanceService.getAmbulanceById(staffHospA, 'amb_beta_01');
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Access denied to ambulance outside your hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-hospital ambulance read');
  });

  await asyncTest('Ambulance: Super Admin can create ambulance for any hospital', async () => {
    const res = await ambulanceService.createAmbulance(superAdmin, {
      vehicleNumber: 'AMB-SUPER-01',
      driverName: 'Super Driver',
      driverPhone: '+1-555-0000',
      hospitalId: hospB_id,
    });
    assert.strictEqual(res.hospitalId, hospB_id);
  });

  // 2. DOCUMENTS NEGATIVE TESTS
  await asyncTest('Documents: Staff in Hospital A cannot create document for Hospital B patient', async () => {
    let thrown = false;
    try {
      await documentsService.createDocument(staffHospA, {
        patientId: 'pat_beta_01', // Patient belongs to Hospital B
        title: 'Cross Tenant Clinical File',
        category: 'Discharge Summary',
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Patient belongs to a different hospital facility/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant patient document creation');
  });

  await asyncTest('Documents: Staff in Hospital A cannot supply another hospitalId', async () => {
    let thrown = false;
    try {
      await documentsService.createDocument(staffHospA, {
        patientId: 'pat_beta_01',
        title: 'Cross Tenant Clinical File',
        hospitalId: hospB_id,
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Cannot create documents for another hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant hospitalId in document creation');
  });

  await asyncTest('Documents: Staff in Hospital A cannot read document in Hospital B', async () => {
    let thrown = false;
    try {
      await documentsService.getDocumentById(staffHospA, 'doc_beta_01');
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Access denied to document outside your hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant document read');
  });

  await asyncTest('Documents: Staff in Hospital A cannot delete document in Hospital B', async () => {
    let thrown = false;
    try {
      await documentsService.deleteDocument(staffHospA, 'doc_beta_01');
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant document deletion');
  });

  // 3. INSURANCE CLAIMS NEGATIVE TESTS
  await asyncTest('Insurance: Staff in Hospital A cannot create claim for Hospital B patient', async () => {
    let thrown = false;
    try {
      await insuranceService.createClaim(staffHospA, {
        patientId: 'pat_beta_01', // Patient belongs to Hospital B
        insuranceCompany: 'MediShield',
        policyNumber: 'POL-999',
        claimAmount: 2500,
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Patient belongs to a different hospital facility/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant insurance claim creation');
  });

  await asyncTest('Insurance: Staff in Hospital A cannot supply another hospitalId', async () => {
    let thrown = false;
    try {
      await insuranceService.createClaim(staffHospA, {
        patientId: 'pat_beta_01',
        insuranceCompany: 'MediShield',
        policyNumber: 'POL-999',
        claimAmount: 2500,
        hospitalId: hospB_id,
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Cannot create insurance claims for another hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant hospitalId in claim creation');
  });

  await asyncTest('Insurance: Staff in Hospital A cannot read claim in Hospital B', async () => {
    let thrown = false;
    try {
      await insuranceService.getClaimById(staffHospA, 'clm_beta_01');
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Access denied to claim outside your hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant claim read');
  });

  // 4. APPOINTMENTS NEGATIVE TESTS
  await asyncTest('Appointments: Staff in Hospital A cannot pass hospitalId of Hospital B', async () => {
    let thrown = false;
    try {
      await appointmentsService.createAppointment(staffHospA, {
        patientId: 'pat_beta_01',
        doctorId: 'doc_beta_01',
        appointmentDate: '2026-10-20',
        appointmentTime: '10:00',
        department: 'Cardiology',
        hospitalId: hospB_id, // Trying to schedule in Hospital B
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 403, 'Should throw 403 Forbidden');
      assert.match(err.message, /Cannot schedule appointments for another hospital tenant/i);
    }
    assert.strictEqual(thrown, true, 'Should reject cross-tenant appointment creation');
  });

  console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTenantIsolationSuite().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
