const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../../dist/app.module');
const { PrescriptionsService } = require('../../dist/prescriptions/prescriptions.service');
const { PharmacyService } = require('../../dist/pharmacy/pharmacy.service');
const { ConsultationsService } = require('../../dist/consultations/consultations.service');
const { AppointmentsService } = require('../../dist/appointments/appointments.service');
const { DashboardService } = require('../../dist/dashboard/dashboard.service');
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

async function runPhase6Tests() {
  console.log('================================================================');
  console.log('=== PHASE 6: REAL PRESCRIPTION & MEDICATION TEST SUITE ===');
  console.log('================================================================\n');

  let app;
  try {
    app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const prescriptionsService = app.get(PrescriptionsService);
    const pharmacyService = app.get(PharmacyService);
    const consultationsService = app.get(ConsultationsService);
    const appointmentsService = app.get(AppointmentsService);
    const dashboardService = app.get(DashboardService);
    const prisma = app.get(PrismaService);

    const ts = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);

    // =========================================================================
    // 0. Setup Multi-Tenancy Hospitals & Users
    // =========================================================================
    let hospA = await prisma.hospital.findFirst({ where: { code: 'HOSP-P6A' } });
    if (!hospA) {
      hospA = await prisma.hospital.create({
        data: {
          id: `hosp-p6-a-${ts}`,
          code: 'HOSP-P6A',
          name: 'Metro General Hospital',
          address: '100 Metro Ave',
          phone: '+1 (555) 016-1111',
          email: 'contact@metrogeneral.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    let hospB = await prisma.hospital.findFirst({ where: { code: 'HOSP-P6B' } });
    if (!hospB) {
      hospB = await prisma.hospital.create({
        data: {
          id: `hosp-p6-b-${ts}`,
          code: 'HOSP-P6B',
          name: 'River Valley Clinic',
          address: '200 River Rd',
          phone: '+1 (555) 016-2222',
          email: 'contact@rivervalley.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    const defaultHash = await bcrypt.hash('SecureRxPassword123!', 10);

    // Doctors
    const doctorUserA = {
      id: `user-doc-p6a-${ts}`,
      doctorId: `doc-p6-a-${ts}`,
      doctorCode: `DOC-6A-${ts.toString().slice(-4)}`,
      name: 'Dr. Gregory House',
      email: `house.${ts}@metrogeneral.org`,
      role: 'doctor',
      hospitalId: hospA.id,
      scope: 'ALL',
    };

    const doctorUserB = {
      id: `user-doc-p6b-${ts}`,
      doctorId: `doc-p6-b-${ts}`,
      doctorCode: `DOC-6B-${ts.toString().slice(-4)}`,
      name: 'Dr. John Watson',
      email: `watson.${ts}@rivervalley.org`,
      role: 'doctor',
      hospitalId: hospB.id,
      scope: 'ASSIGNED',
    };

    await prisma.doctor.create({
      data: {
        id: doctorUserA.doctorId,
        customId: doctorUserA.doctorCode,
        name: doctorUserA.name,
        email: doctorUserA.email,
        phone: '+1 555-601-0001',
        department: 'Internal Medicine',
        specialization: 'Diagnostics',
        qualification: 'MD',
        hospitalId: hospA.id,
        isAvailable: true,
        status: 'Active',
      },
    });

    await prisma.doctor.create({
      data: {
        id: doctorUserB.doctorId,
        customId: doctorUserB.doctorCode,
        name: doctorUserB.name,
        email: doctorUserB.email,
        phone: '+1 555-601-0002',
        department: 'General Practice',
        specialization: 'Family Medicine',
        qualification: 'MBBS',
        hospitalId: hospB.id,
        isAvailable: true,
        status: 'Active',
      },
    });

    // Staff Users
    const superAdmin = {
      id: `user-super-admin-${ts}`,
      name: 'Global Super Admin',
      email: `super.${ts}@hms.internal`,
      role: 'super_admin',
    };

    const hospitalAdminA = {
      id: `user-admin-p6a-${ts}`,
      name: 'Admin Lisa Cuddy',
      email: `cuddy.${ts}@metrogeneral.org`,
      role: 'hospital_admin',
      hospitalId: hospA.id,
    };

    const receptionistA = {
      id: `user-rec-p6a-${ts}`,
      name: 'Receptionist Pam',
      email: `pam.${ts}@metrogeneral.org`,
      role: 'receptionist',
      hospitalId: hospA.id,
    };

    const nurseA = {
      id: `user-nurse-p6a-${ts}`,
      name: 'Nurse Jackie',
      email: `jackie.${ts}@metrogeneral.org`,
      role: 'nurse',
      hospitalId: hospA.id,
    };

    const pharmacistA = {
      id: `user-pharm-p6a-${ts}`,
      name: 'Pharmacist Walter',
      email: `walter.${ts}@metrogeneral.org`,
      role: 'pharmacist',
      hospitalId: hospA.id,
    };

    // Patients
    const patient1 = await prisma.patient.create({
      data: {
        id: `pat-p6-1-${ts}`,
        customId: `P6001-${ts.toString().slice(-4)}`,
        firstName: 'Arthur',
        lastName: 'Dent',
        email: `arthur.dent.${ts}@galaxy.org`,
        phone: '+1 (555) 601-1001',
        dateOfBirth: '1982-03-11',
        age: 44,
        gender: 'Male',
        address: '15 Earth Lane',
        emergencyContactName: 'Ford Prefect',
        emergencyContactPhone: '+1 (555) 601-9999',
        hospitalId: hospA.id,
        status: 'Active',
      },
    });

    const patient2 = await prisma.patient.create({
      data: {
        id: `pat-p6-2-${ts}`,
        customId: `P6002-${ts.toString().slice(-4)}`,
        firstName: 'Tricia',
        lastName: 'McMillan',
        email: `trillian.${ts}@galaxy.org`,
        phone: '+1 (555) 601-1002',
        dateOfBirth: '1986-07-22',
        age: 40,
        gender: 'Female',
        address: '42 Sub-Etha Way',
        emergencyContactName: 'Zaphod Beeblebrox',
        emergencyContactPhone: '+1 (555) 601-8888',
        hospitalId: hospA.id,
        status: 'Active',
      },
    });

    const patient3 = await prisma.patient.create({
      data: {
        id: `pat-p6-3-${ts}`,
        customId: `P6003-${ts.toString().slice(-4)}`,
        firstName: 'River',
        lastName: 'Song',
        email: `river.${ts}@tardis.org`,
        phone: '+1 (555) 601-1003',
        dateOfBirth: '1975-10-15',
        age: 51,
        gender: 'Female',
        address: '50 River Bank',
        emergencyContactName: 'The Doctor',
        emergencyContactPhone: '+1 (555) 601-7777',
        hospitalId: hospB.id,
        status: 'Active',
      },
    });

    const patientUser1 = {
      id: `user-pat1-${ts}`,
      patientId: patient1.id,
      patientCode: patient1.customId,
      name: 'Arthur Dent',
      email: patient1.email,
      role: 'patient',
      hospitalId: hospA.id,
    };

    const patientUser2 = {
      id: `user-pat2-${ts}`,
      patientId: patient2.id,
      patientCode: patient2.customId,
      name: 'Tricia McMillan',
      email: patient2.email,
      role: 'patient',
      hospitalId: hospA.id,
    };

    // Medicines in PostgreSQL
    const medAmox = await prisma.medicine.create({
      data: {
        id: `med-amox-${ts}`,
        customId: `MED-AMX-${ts.toString().slice(-4)}`,
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin Trihydrate',
        category: 'Antibiotics',
        dosageForm: 'Capsule',
        strength: '500mg',
        manufacturer: 'Pfizer Labs',
        batchNumber: `BAT-AMX-${ts.toString().slice(-4)}`,
        expiryDate: '2028-12-31',
        purchasePrice: 5.0,
        unitPrice: 10.0,
        sellingPrice: 12.5,
        stockQuantity: 150,
        minStockLevel: 20,
        reorderQuantity: 100,
        hospitalId: hospA.id,
        status: 'In Stock',
        isActive: true,
      },
    });

    const medPara = await prisma.medicine.create({
      data: {
        id: `med-para-${ts}`,
        customId: `MED-PAR-${ts.toString().slice(-4)}`,
        name: 'Paracetamol 650mg',
        genericName: 'Acetaminophen',
        category: 'Analgesics',
        dosageForm: 'Tablet',
        strength: '650mg',
        manufacturer: 'GSK Healthcare',
        batchNumber: `BAT-PAR-${ts.toString().slice(-4)}`,
        expiryDate: '2029-06-30',
        purchasePrice: 2.0,
        unitPrice: 4.0,
        sellingPrice: 5.0,
        stockQuantity: 200,
        minStockLevel: 30,
        reorderQuantity: 150,
        hospitalId: hospA.id,
        status: 'In Stock',
        isActive: true,
      },
    });

    const medHospB = await prisma.medicine.create({
      data: {
        id: `med-hospb-${ts}`,
        customId: `MED-HB-${ts.toString().slice(-4)}`,
        name: 'Ibuprofen 400mg',
        genericName: 'Ibuprofen',
        category: 'Analgesics',
        dosageForm: 'Tablet',
        strength: '400mg',
        manufacturer: 'Abbott',
        batchNumber: `BAT-IBU-${ts.toString().slice(-4)}`,
        expiryDate: '2028-08-31',
        purchasePrice: 3.0,
        unitPrice: 6.0,
        sellingPrice: 7.5,
        stockQuantity: 80,
        hospitalId: hospB.id,
        status: 'In Stock',
        isActive: true,
      },
    });

    // Clinical Consultation in PostgreSQL
    const consultation1 = await prisma.consultation.create({
      data: {
        id: `cns-p6-1-${ts}`,
        customId: `CNS-P6-${ts.toString().slice(-4)}`,
        hospitalId: hospA.id,
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        chiefComplaint: 'Acute bacterial pharyngitis and fever',
        clinicalNotes: 'Throat erythema with exudate. Temperature 38.6C. Cervical lymphadenopathy.',
        diagnosis: 'Streptococcal Pharyngitis (ICD-10 J02.0)',
        icd10Code: 'J02.0',
        status: 'In_Consultation',
      },
    });

    // Consultation belonging to Hospital B / Doctor B
    const consultationB = await prisma.consultation.create({
      data: {
        id: `cns-p6-b-${ts}`,
        customId: `CNS-HB-${ts.toString().slice(-4)}`,
        hospitalId: hospB.id,
        patientId: patient3.id,
        doctorId: doctorUserB.doctorId,
        date: todayStr,
        chiefComplaint: 'Migraine headache',
        clinicalNotes: 'Photophobia and unilateral headache.',
        diagnosis: 'Migraine with aura (ICD-10 G43.109)',
        icd10Code: 'G43.109',
        status: 'In_Consultation',
      },
    });

    // =========================================================================
    // TEST 1: Medication Retrieval and Search from PostgreSQL
    // =========================================================================
    console.log('--- Test 1: Real Medication Retrieval & Formulary Search from PostgreSQL ---');
    const medList = await prescriptionsService.listMedications(doctorUserA, { search: 'Amox' });
    assert(medList && Array.isArray(medList.data), '1a. listMedications returns structured list');
    assert(medList.data.some((m) => m.name.includes('Amoxicillin')), '1b. Search for "Amox" finds Amoxicillin in PostgreSQL');
    assert(medList.pagination.total >= 1, '1c. Pagination metadata returned accurately');

    const medById = await prescriptionsService.getMedicationById(doctorUserA, medAmox.id);
    assert(medById && medById.id === medAmox.id, '1d. getMedicationById returns exact record');
    assert(medById.stockQuantity === 150, '1e. Medication stockQuantity retrieved from PostgreSQL');

    // Cross-hospital medication isolation
    let crossMedBlocked = false;
    try {
      await prescriptionsService.getMedicationById(doctorUserA, medHospB.id);
    } catch (e) {
      if (e.status === 403) crossMedBlocked = true;
    }
    assert(crossMedBlocked, '1f. Hospital A doctor accessing Hospital B medication rejected with 403 Forbidden');

    // =========================================================================
    // TEST 2: Doctor Creates Real Prescription with Multiple Items
    // =========================================================================
    console.log('\n--- Test 2: Doctor creates real Prescription with multiple line items in PostgreSQL ---');
    const rxPayload = {
      patientId: patient1.id,
      doctorId: doctorUserA.doctorId,
      consultationId: consultation1.id,
      date: todayStr,
      diagnosis: 'Streptococcal Pharyngitis',
      notes: 'Take full course of antibiotics even if feeling better. Rest and maintain hydration.',
      status: 'Issued',
      medicines: [
        {
          medicineId: medAmox.id,
          medicineName: 'Amoxicillin 500mg',
          dosage: '500 mg',
          frequency: 'Three times daily (TDS)',
          duration: '7 days',
          route: 'Oral',
          quantity: 21,
          instructions: 'Take with food and full glass of water',
        },
        {
          medicineId: medPara.id,
          medicineName: 'Paracetamol 650mg',
          dosage: '650 mg',
          frequency: 'Every 6 hours as needed (PRN)',
          duration: '3 days',
          route: 'Oral',
          quantity: 12,
          instructions: 'Take for fever or throat pain',
        },
      ],
    };

    const createdRx = await prescriptionsService.createPrescription(doctorUserA, rxPayload);
    assert(createdRx && createdRx.id, '2a. Prescription created with generated UUID');
    assert(createdRx.customId && createdRx.customId.startsWith('RX-'), `2b. Authoritative customId assigned: ${createdRx.customId}`);
    assert(createdRx.patientName === 'Arthur Dent', '2c. Patient name resolved accurately');
    assert(createdRx.doctorName === 'Dr. Gregory House', '2d. Doctor name resolved accurately');
    assert(createdRx.status === 'Issued', '2e. Prescription status initialized to Issued');
    assert(createdRx.items && createdRx.items.length === 2, '2f. Contains exactly 2 medication items');

    // Verify direct PostgreSQL persistence
    const pgRx = await prisma.prescription.findFirst({
      where: { id: createdRx.id },
      include: { items: true, patient: true, doctor: true, consultation: true },
    });
    assert(pgRx !== null, '2g. Prescription persisted in PostgreSQL prescriptions table');
    assert(pgRx.patientId === patient1.id, '2h. Foreign key patientId matches Patient table');
    assert(pgRx.doctorId === doctorUserA.doctorId, '2i. Foreign key doctorId matches Doctor table');
    assert(pgRx.consultationId === consultation1.id, '2j. Foreign key consultationId matches Consultation table');
    assert(pgRx.items.length === 2, '2k. Items persisted in PostgreSQL prescription_items table');

    // Verify consultation.prescriptionId link
    const updatedConsultation = await prisma.consultation.findFirst({
      where: { id: consultation1.id },
    });
    assert(updatedConsultation.prescriptionId === createdRx.id, '2l. Consultation prescriptionId foreign key linked to created prescription');

    // =========================================================================
    // TEST 3: Multiple Line Items Structured Fields Verification
    // =========================================================================
    console.log('\n--- Test 3: Structured dosage, frequency, route, and duration fields ---');
    const item1 = pgRx.items.find((i) => i.medicineName.includes('Amoxicillin'));
    const item2 = pgRx.items.find((i) => i.medicineName.includes('Paracetamol'));
    assert(item1 && item1.dosage === '500 mg', '3a. Item 1 dosage saved as 500 mg');
    assert(item1 && item1.frequency.includes('Three times daily'), '3b. Item 1 frequency saved as TDS');
    assert(item1 && item1.duration === '7 days', '3c. Item 1 duration saved as 7 days');
    assert(item1 && item1.quantity === 21, '3d. Item 1 quantity saved as 21');
    assert(item2 && item2.dosage === '650 mg', '3e. Item 2 dosage saved as 650 mg');
    assert(item2 && item2.quantity === 12, '3f. Item 2 quantity saved as 12');

    // =========================================================================
    // TEST 4: Prescription Retrieval by ID
    // =========================================================================
    console.log('\n--- Test 4: Prescription retrieval by UUID and customId ---');
    const fetchedById = await prescriptionsService.getPrescriptionById(doctorUserA, createdRx.id);
    assert(fetchedById && fetchedById.id === createdRx.id, '4a. Retrieved by UUID successfully');

    const fetchedByCustomId = await prescriptionsService.getPrescriptionById(doctorUserA, createdRx.customId);
    assert(fetchedByCustomId && fetchedByCustomId.id === createdRx.id, '4b. Retrieved by customId successfully');

    // =========================================================================
    // TEST 5: Prescription List Filtering
    // =========================================================================
    console.log('\n--- Test 5: Prescription list filtering and search ---');
    const listAll = await prescriptionsService.listPrescriptions(doctorUserA, {});
    assert(listAll.data.length >= 1, '5a. List all prescriptions returns data');

    const listByStatus = await prescriptionsService.listPrescriptions(doctorUserA, { status: 'Issued' });
    assert(listByStatus.data.every((r) => r.status === 'Issued'), '5b. Status filter returns only Issued prescriptions');

    const listByPatient = await prescriptionsService.listPrescriptions(doctorUserA, { patientId: patient1.id });
    assert(listByPatient.data.every((r) => r.patientId === patient1.id), '5c. Patient filter returns only Patient 1 prescriptions');

    const listBySearch = await prescriptionsService.listPrescriptions(doctorUserA, { search: 'Arthur' });
    assert(listBySearch.data.some((r) => r.patientName.includes('Arthur')), '5d. Search by patient name finds prescription');

    // =========================================================================
    // TEST 6: Doctor Isolation & Impersonation Prevention
    // =========================================================================
    console.log('\n--- Test 6: Doctor isolation, impersonation check, and consultation authorization ---');
    // Doctor A attempting to prescribe using Doctor B's ID
    let doctorImpersonationBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserB.doctorId, // trying to spoof Doctor B
        date: todayStr,
        diagnosis: 'Test Spoof',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) doctorImpersonationBlocked = true;
    }
    assert(doctorImpersonationBlocked, '6a. Doctor attempting to submit another doctor ID rejected with 403 Forbidden');

    // Doctor A attempting to link to Doctor B's consultation
    let foreignConsultationBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        consultationId: consultationB.id, // Consultation belongs to Hospital B / Doctor B
        date: todayStr,
        diagnosis: 'Test Unauthorized Consultation',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) foreignConsultationBlocked = true;
    }
    assert(foreignConsultationBlocked, '6b. Doctor attempting to link foreign consultation rejected with 403 Forbidden');

    // Doctor A attempting to prescribe to Patient 3 (Hospital B)
    let foreignPatientBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient3.id, // Belongs to Hospital B
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Cross hospital attempt',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) foreignPatientBlocked = true;
    }
    assert(foreignPatientBlocked, '6c. Doctor attempting to prescribe to another hospital patient rejected with 403 Forbidden');

    // =========================================================================
    // TEST 7: Patient Isolation in Portal
    // =========================================================================
    console.log('\n--- Test 7: Patient portal isolation and privacy boundaries ---');
    // Patient 1 views own prescription
    const pat1OwnRx = await prescriptionsService.getPrescriptionById(patientUser1, createdRx.id);
    assert(pat1OwnRx && pat1OwnRx.id === createdRx.id, '7a. Patient 1 accesses own prescription successfully');

    // Patient 2 attempts to view Patient 1's prescription
    let pat2Blocked = false;
    try {
      await prescriptionsService.getPrescriptionById(patientUser2, createdRx.id);
    } catch (e) {
      if (e.status === 403) pat2Blocked = true;
    }
    assert(pat2Blocked, "7b. Patient 2 accessing Patient 1's prescription rejected with 403 Forbidden");

    // Patient 1 queries listPrescriptions with query.patientId = patient2.id
    let patManipulateQueryBlocked = false;
    try {
      await prescriptionsService.listPrescriptions(patientUser1, { patientId: patient2.id });
    } catch (e) {
      if (e.status === 403) patManipulateQueryBlocked = true;
    }
    assert(patManipulateQueryBlocked, '7c. Patient attempting to query another patientId in list rejected with 403 Forbidden');

    // Patient 1 normal list query returns ONLY own prescriptions
    const pat1List = await prescriptionsService.listPrescriptions(patientUser1, {});
    assert(pat1List.data.every((r) => r.patientId === patient1.id), "7d. Patient's list returns strictly own prescriptions");

    // Patient role attempting to create prescription
    let patientCreateBlocked = false;
    try {
      await prescriptionsService.createPrescription(patientUser1, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Self Diagnosis',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) patientCreateBlocked = true;
    }
    assert(patientCreateBlocked, '7e. Patient attempting to create prescription rejected with 403 Forbidden');

    // =========================================================================
    // TEST 8: Multi-Hospital Isolation
    // =========================================================================
    console.log('\n--- Test 8: Hospital Multi-Tenancy Isolation ---');
    let hospBStaffAccessBlocked = false;
    try {
      await prescriptionsService.getPrescriptionById(doctorUserB, createdRx.id);
    } catch (e) {
      if (e.status === 403) hospBStaffAccessBlocked = true;
    }
    assert(hospBStaffAccessBlocked, '8a. Hospital B doctor accessing Hospital A prescription rejected with 403 Forbidden');

    // Hospital A creating prescription targeting Hospital B hospitalId
    let hospMismatchBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        hospitalId: hospB.id,
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Mismatched hospital',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) hospMismatchBlocked = true;
    }
    assert(hospMismatchBlocked, '8b. Staff attempting cross-hospital creation rejected with 403 Forbidden');

    // =========================================================================
    // TEST 9: RBAC Unauthorized Prescribing Tests
    // =========================================================================
    console.log('\n--- Test 9: RBAC Role Checks (Receptionist, Nurse, Pharmacist) ---');
    let receptionistCreateBlocked = false;
    try {
      await prescriptionsService.createPrescription(receptionistA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Cold',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) receptionistCreateBlocked = true;
    }
    assert(receptionistCreateBlocked, '9a. Receptionist attempting to prescribe rejected with 403 Forbidden');

    let nurseCreateBlocked = false;
    try {
      await prescriptionsService.createPrescription(nurseA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Cold',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) nurseCreateBlocked = true;
    }
    assert(nurseCreateBlocked, '9b. Nurse attempting to prescribe rejected with 403 Forbidden');

    let pharmacistCreateBlocked = false;
    try {
      await prescriptionsService.createPrescription(pharmacistA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Cold',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 403) pharmacistCreateBlocked = true;
    }
    assert(pharmacistCreateBlocked, '9c. Pharmacist attempting to create prescription rejected with 403 Forbidden');

    // =========================================================================
    // TEST 10: Validation of Prescription Items
    // =========================================================================
    console.log('\n--- Test 10: Prescription item validation constraints ---');
    // Empty medicines array
    let emptyMedsBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Checkup',
        medicines: [],
      });
    } catch (e) {
      if (e.status === 400) emptyMedsBlocked = true;
    }
    assert(emptyMedsBlocked, '10a. Empty medicines array rejected with 400 BadRequest');

    // Invalid non-existent medicineId
    let invalidMedIdBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Checkup',
        medicines: [{ medicineId: 'med-non-existent-999', medicineName: 'Fake Drug', dosage: '10mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 400) invalidMedIdBlocked = true;
    }
    assert(invalidMedIdBlocked, '10b. Invalid medicineId rejected with 400 BadRequest');

    // Invalid duration (0 days)
    let invalidDurationBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Checkup',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '0 days', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 400) invalidDurationBlocked = true;
    }
    assert(invalidDurationBlocked, '10c. Invalid duration (0 days) rejected with 400 BadRequest');

    // Invalid quantity (negative or 0)
    let invalidQtyBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Checkup',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', quantity: 0 }],
      });
    } catch (e) {
      if (e.status === 400) invalidQtyBlocked = true;
    }
    assert(invalidQtyBlocked, '10d. Invalid quantity (0) rejected with 400 BadRequest');

    // Invalid route
    let invalidRouteBlocked = false;
    try {
      await prescriptionsService.createPrescription(doctorUserA, {
        patientId: patient1.id,
        doctorId: doctorUserA.doctorId,
        date: todayStr,
        diagnosis: 'Checkup',
        medicines: [{ medicineName: 'Aspirin', dosage: '100mg', frequency: 'OD', duration: '5 days', route: 'Telepathic', quantity: 5 }],
      });
    } catch (e) {
      if (e.status === 400) invalidRouteBlocked = true;
    }
    assert(invalidRouteBlocked, '10e. Invalid administration route rejected with 400 BadRequest');

    // =========================================================================
    // TEST 11: Prescription Draft & Issue Lifecycle
    // =========================================================================
    console.log('\n--- Test 11: Draft creation, draft editing, and issue transition ---');
    const draftRx = await prescriptionsService.createPrescription(doctorUserA, {
      patientId: patient2.id,
      doctorId: doctorUserA.doctorId,
      date: todayStr,
      diagnosis: 'Tension headache',
      status: 'Draft',
      notes: 'Initial clinical evaluation',
      medicines: [
        {
          medicineId: medPara.id,
          medicineName: 'Paracetamol 650mg',
          dosage: '650 mg',
          frequency: 'Twice daily',
          duration: '3 days',
          quantity: 6,
        },
      ],
    });
    assert(draftRx.status === 'Draft', '11a. Prescription created with Draft status');

    // Update draft prescription
    const updatedDraft = await prescriptionsService.updatePrescription(doctorUserA, draftRx.id, {
      notes: 'Updated advice: drink extra water',
      diagnosis: 'Tension headache (mild)',
    });
    assert(updatedDraft.notes.includes('extra water'), '11b. Draft prescription successfully modified');

    // Issue the prescription
    const issuedRx = await prescriptionsService.issuePrescription(doctorUserA, draftRx.id);
    assert(issuedRx.status === 'Issued', '11c. Draft transitioned to Issued status');

    const pgIssued = await prisma.prescription.findFirst({ where: { id: draftRx.id } });
    assert(pgIssued.status === 'Issued', '11d. Status persisted as Issued in PostgreSQL');

    // =========================================================================
    // TEST 12: Issued Prescription Modification Protection
    // =========================================================================
    console.log('\n--- Test 12: Issued prescription modification & deletion protection ---');
    let editIssuedBlocked = false;
    try {
      await prescriptionsService.updatePrescription(doctorUserA, draftRx.id, {
        notes: 'Attempting to change clinical record after issuance',
      });
    } catch (e) {
      if (e.status === 400) editIssuedBlocked = true;
    }
    assert(editIssuedBlocked, '12a. Modification of issued prescription rejected with 400 BadRequest');

    let deleteIssuedBlocked = false;
    try {
      await prescriptionsService.deletePrescription(hospitalAdminA, draftRx.id);
    } catch (e) {
      if (e.status === 400) deleteIssuedBlocked = true;
    }
    assert(deleteIssuedBlocked, '12b. Physical deletion of issued prescription rejected with 400 BadRequest');

    // =========================================================================
    // TEST 13: Prescription Cancellation Workflow
    // =========================================================================
    console.log('\n--- Test 13: Prescription cancellation flow ---');
    const cancelledRx = await prescriptionsService.cancelPrescription(doctorUserA, draftRx.id, {
      reason: 'Patient reported adverse drug reaction',
    });
    assert(cancelledRx.status === 'Cancelled', '13a. Prescription status changed to Cancelled');
    assert(cancelledRx.notes.includes('adverse drug reaction'), '13b. Cancellation reason recorded in notes');

    const pgCancelled = await prisma.prescription.findFirst({ where: { id: draftRx.id } });
    assert(pgCancelled.status === 'Cancelled', '13c. Cancelled status persisted in PostgreSQL');

    // Attempting to re-issue cancelled prescription
    let reIssueCancelledBlocked = false;
    try {
      await prescriptionsService.issuePrescription(doctorUserA, draftRx.id);
    } catch (e) {
      if (e.status === 400) reIssueCancelledBlocked = true;
    }
    assert(reIssueCancelledBlocked, '13d. Re-issuing cancelled prescription rejected with 400 BadRequest');

    // =========================================================================
    // TEST 14: Pharmacy Dispense Integration
    // =========================================================================
    console.log('\n--- Test 14: Pharmacist Dispense Integration ---');
    const dispenseResult = await pharmacyService.dispensePrescription(pharmacistA, createdRx.id, {});
    assert(dispenseResult && dispenseResult.success === true, '14a. Pharmacist successfully dispensed prescription');

    const pgDispensedRx = await prisma.prescription.findFirst({ where: { id: createdRx.id } });
    assert(pgDispensedRx.isDispensed === true, '14b. Prescription isDispensed set to true in PostgreSQL');

    // Attempting to cancel already dispensed prescription
    let cancelDispensedBlocked = false;
    try {
      await prescriptionsService.cancelPrescription(doctorUserA, createdRx.id, {
        reason: 'Attempting to cancel dispensed prescription',
      });
    } catch (e) {
      if (e.status === 400) cancelDispensedBlocked = true;
    }
    assert(cancelDispensedBlocked, '14c. Cancelling already dispensed prescription rejected with 400 BadRequest');

    // =========================================================================
    // TEST 15: PostgreSQL Audit Logging
    // =========================================================================
    console.log('\n--- Test 15: PostgreSQL Audit Logging Verification ---');
    const rxAuditLogs = await prisma.auditLog.findMany({
      where: { module: 'prescriptions', hospitalId: hospA.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert(rxAuditLogs.length >= 3, `15a. Audit logs recorded in PostgreSQL (found: ${rxAuditLogs.length})`);
    assert(rxAuditLogs.some((l) => l.action === 'PRESCRIPTION_CREATED'), '15b. PRESCRIPTION_CREATED audit log found');
    assert(rxAuditLogs.some((l) => l.action === 'PRESCRIPTION_ISSUED'), '15c. PRESCRIPTION_ISSUED audit log found');
    assert(rxAuditLogs.some((l) => l.action === 'PRESCRIPTION_CANCELLED'), '15d. PRESCRIPTION_CANCELLED audit log found');

    // =========================================================================
    // TEST 16: Dashboard Prescription KPIs from PostgreSQL
    // =========================================================================
    console.log('\n--- Test 16: Dashboard KPIs calculated from PostgreSQL ---');
    const dashboardStats = await dashboardService.getStats(hospitalAdminA);
    assert(dashboardStats.totalPrescriptions !== undefined && dashboardStats.totalPrescriptions >= 2, `16a. totalPrescriptions KPI calculated from PostgreSQL (actual: ${dashboardStats.totalPrescriptions})`);
    assert(dashboardStats.todayPrescriptions !== undefined && dashboardStats.todayPrescriptions >= 2, `16b. todayPrescriptions KPI calculated from PostgreSQL (actual: ${dashboardStats.todayPrescriptions})`);

    // =========================================================================
    // TEST 17: HTTP Guard Checks (Unauthenticated, Invalid JWT, Expired JWT)
    // =========================================================================
    console.log('\n--- Test 17: HTTP Authentication Guard Checks ---');
    const baseUrl = 'http://localhost:5000/api';
    try {
      // 1. Unauthenticated request
      const unauthRes = await fetch(`${baseUrl}/prescriptions`);
      assert(unauthRes.status === 401, '17a. Unauthenticated request rejected with 401 Unauthorized');

      // 2. Invalid JWT
      const invalidTokenRes = await fetch(`${baseUrl}/prescriptions`, {
        headers: { Authorization: 'Bearer totally.invalid.token' },
      });
      assert(invalidTokenRes.status === 401, '17b. Invalid JWT rejected with 401 Unauthorized');

      // 3. Expired JWT
      const testSigningSecret =
        process.env.JWT_ACCESS_SECRET ||
        process.env.JWT_SECRET ||
        'test_isolated_ephemeral_jwt_secret_for_unit_tests_only';
      const expiredToken = jwt.sign(
        { sub: 'user-expired', role: 'doctor' },
        testSigningSecret,
        { expiresIn: -10 },
      );
      const expiredRes = await fetch(`${baseUrl}/prescriptions`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      assert(expiredRes.status === 401, '17c. Expired JWT rejected with 401 Unauthorized');
    } catch (httpErr) {
      console.warn('HTTP fetch verification note:', httpErr.message);
    }
  } catch (err) {
    console.error('Test Suite encountered an error:', err);
    failCount++;
  } finally {
    if (app) await app.close();
  }

  console.log('\n================================================================');
  console.log(`=== PHASE 6 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED ===`);
  console.log('================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runPhase6Tests();

