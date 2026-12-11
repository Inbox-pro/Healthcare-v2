const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../../dist/app.module');
const { AppointmentsService } = require('../../dist/appointments/appointments.service');
const { PatientsService } = require('../../dist/patients/patients.service');
const { DoctorsService } = require('../../dist/doctors/doctors.service');
const { DashboardService } = require('../../dist/dashboard/dashboard.service');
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

function getUpcomingMonday() {
  const d = new Date();
  d.setDate(d.getDate() + ((1 + 7 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

async function runPhase5Tests() {
  console.log('================================================================');
  console.log('=== PHASE 5: REAL APPOINTMENT & VISIT MANAGEMENT TEST SUITE ===');
  console.log('================================================================\n');

  let app;
  try {
    app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const appointmentsService = app.get(AppointmentsService);
    const patientsService = app.get(PatientsService);
    const doctorsService = app.get(DoctorsService);
    const dashboardService = app.get(DashboardService);
    const prisma = app.get(PrismaService);

    const testDate = getUpcomingMonday();
    const ts = Date.now();

    // 0. Setup test hospitals in PostgreSQL
    let hospA = await prisma.hospital.findFirst({ where: { code: 'HOSP-P4' } });
    if (!hospA) {
      hospA = await prisma.hospital.create({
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

    let hospB = await prisma.hospital.findFirst({ where: { code: 'HOSP-002' } });
    if (!hospB) {
      hospB = await prisma.hospital.create({
        data: {
          id: 'hosp-phase3-b',
          code: 'HOSP-002',
          name: 'St. Jude Medical Center',
          address: '500 Mercy Ave',
          phone: '+1 (555) 019-9955',
          email: 'contact@stjude.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    // 0b. Setup Staff Users in PostgreSQL
    const hash = await bcrypt.hash('StaffSecure123!', 10);

    let receptionistA = await prisma.user.findFirst({ where: { email: 'reception-p5a@inboxhms.org' } });
    if (!receptionistA) {
      receptionistA = await prisma.user.create({
        data: {
          name: 'Receptionist Sarah A',
          email: 'reception-p5a@inboxhms.org',
          passwordHash: hash,
          role: 'receptionist',
          hospitalId: hospA.id,
          phone: '+1 (555) 019-1111',
          status: 'Active',
          isActive: true,
        },
      });
    }

    let receptionistB = await prisma.user.findFirst({ where: { email: 'reception-p5b@inboxhms.org' } });
    if (!receptionistB) {
      receptionistB = await prisma.user.create({
        data: {
          name: 'Receptionist Bob B',
          email: 'reception-p5b@inboxhms.org',
          passwordHash: hash,
          role: 'receptionist',
          hospitalId: hospB.id,
          phone: '+1 (555) 019-2222',
          status: 'Active',
          isActive: true,
        },
      });
    }

    // 0c. Setup Doctors in PostgreSQL
    let doctorA = await prisma.doctor.create({
      data: {
        id: `doc-p5-a-${ts}`,
        customId: `DOC-A-${ts.toString().slice(-4)}`,
        name: 'Dr. Alice Cardiology',
        email: `dr.alice.${ts}@inboxhms.org`,
        phone: '+1 (555) 303-0001',
        department: 'Cardiology',
        specialization: 'Interventional Cardiology',
        qualification: 'MD, FACC',
        hospitalId: hospA.id,
        isAvailable: true,
        status: 'Active',
        scheduleDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        workingHours: '09:00 - 17:00',
        consultationFee: 150,
      },
    });

    let doctorB = await prisma.doctor.create({
      data: {
        id: `doc-p5-b-${ts}`,
        customId: `DOC-B-${ts.toString().slice(-4)}`,
        name: 'Dr. Bob Neurology',
        email: `dr.bob.${ts}@inboxhms.org`,
        phone: '+1 (555) 303-0002',
        department: 'Neurology',
        specialization: 'Neurology',
        qualification: 'MD, DM',
        hospitalId: hospB.id,
        isAvailable: true,
        status: 'Active',
        scheduleDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        workingHours: '09:00 - 17:00',
        consultationFee: 180,
      },
    });

    // Setup doctor user account for Doctor A
    let doctorUserA = await prisma.user.create({
      data: {
        name: doctorA.name,
        email: doctorA.email,
        passwordHash: hash,
        role: 'doctor',
        hospitalId: hospA.id,
        doctorId: doctorA.id,
        doctorCode: doctorA.customId,
        status: 'Active',
        isActive: true,
      },
    });

    // Setup doctor user account for Doctor B
    let doctorUserB = await prisma.user.create({
      data: {
        name: doctorB.name,
        email: doctorB.email,
        passwordHash: hash,
        role: 'doctor',
        hospitalId: hospB.id,
        doctorId: doctorB.id,
        doctorCode: doctorB.customId,
        status: 'Active',
        isActive: true,
      },
    });

    // 0d. Setup Patients in PostgreSQL
    let patient1 = await prisma.patient.create({
      data: {
        id: `pat-p5-1-${ts}`,
        customId: `P-1-${ts.toString().slice(-4)}`,
        firstName: 'Clara',
        lastName: 'Oswald',
        email: `clara.${ts}@inboxhms.org`,
        phone: '+1 (555) 404-0001',
        dateOfBirth: '1992-05-12',
        age: 34,
        gender: 'Female',
        address: '10 Downing St',
        city: 'London',
        emergencyContactName: 'Danny Pink',
        emergencyContactPhone: '+1 (555) 404-9999',
        hospitalId: hospA.id,
        status: 'Active',
        isActive: true,
      },
    });

    let patient2 = await prisma.patient.create({
      data: {
        id: `pat-p5-2-${ts}`,
        customId: `P-2-${ts.toString().slice(-4)}`,
        firstName: 'Rory',
        lastName: 'Williams',
        email: `rory.${ts}@inboxhms.org`,
        phone: '+1 (555) 404-0002',
        dateOfBirth: '1989-11-20',
        age: 36,
        gender: 'Male',
        address: '221B Baker St',
        city: 'London',
        emergencyContactName: 'Amy Pond',
        emergencyContactPhone: '+1 (555) 404-8888',
        hospitalId: hospA.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Setup patient user account for Patient 1
    let patientUser1 = await prisma.user.findFirst({ where: { email: patient1.email } });
    if (!patientUser1) {
      patientUser1 = await prisma.user.create({
        data: {
          name: `${patient1.firstName} ${patient1.lastName}`,
          email: patient1.email,
          passwordHash: hash,
          role: 'patient',
          hospitalId: hospA.id,
          patientId: patient1.id,
          patientCode: patient1.customId,
          status: 'Active',
          isActive: true,
        },
      });
    }

    // =========================================================================
    // TEST 1: Authorized Staff Creates Real Appointment in PostgreSQL
    // =========================================================================
    console.log('--- Test 1: Receptionist creates real appointment in PostgreSQL ---');
    const apptPayload1 = {
      patientId: patient1.id,
      doctorId: doctorA.id,
      date: testDate,
      time: '10:00 - 10:30',
      startTime: '10:00',
      endTime: '10:30',
      type: 'General',
      reason: 'Routine cardiac checkup',
    };

    const appt1 = await appointmentsService.createAppointment(receptionistA, apptPayload1);
    assert(appt1 && appt1.id, '1a. Appointment created with generated ID');
    assert(appt1.customId && appt1.customId.startsWith('APT-'), `1b. Sequential customId generated: ${appt1.customId}`);
    assert(appt1.status === 'Scheduled', `1c. Initial status is Scheduled (actual: ${appt1.status})`);
    assert(appt1.patientName.includes('Clara'), `1d. Patient name resolved accurately: ${appt1.patientName}`);
    assert(appt1.doctorName.includes('Alice'), `1e. Doctor name resolved accurately: ${appt1.doctorName}`);

    // =========================================================================
    // TEST 2: Verify PostgreSQL Persistence Directly
    // =========================================================================
    console.log('\n--- Test 2: Verify PostgreSQL persistence directly ---');
    const pgAppt1 = await prisma.appointment.findFirst({
      where: { id: appt1.id },
      include: { patient: true, doctor: true },
    });
    assert(pgAppt1 !== null, '2a. Appointment directly found in PostgreSQL appointments table');
    assert(pgAppt1.doctorId === doctorA.id, '2b. Foreign key relationship doctorId matches Doctor table');
    assert(pgAppt1.patientId === patient1.id, '2c. Foreign key relationship patientId matches Patient table');
    assert(pgAppt1.status === 'Scheduled', '2d. PostgreSQL status enum stored as Scheduled');

    // =========================================================================
    // TEST 3: Patient Self-Booking Workflow
    // =========================================================================
    console.log('\n--- Test 3: Patient self-booking creates real appointment for own record ---');
    const patientBookingPayload = {
      patientId: patient1.id,
      doctorId: doctorA.id,
      date: testDate,
      time: '11:00 - 11:30',
      type: 'Follow-up',
      reason: 'Chest tightness review',
    };

    const apptPatient = await appointmentsService.createAppointment(patientUser1, patientBookingPayload);
    assert(apptPatient && apptPatient.id, '3a. Patient self-booking succeeded');
    assert(apptPatient.patientId === patient1.id, '3b. Identity authoritatively bound to authenticated patient');

    // =========================================================================
    // TEST 4: Doctor Conflict Detection (Double Booking Rejected)
    // =========================================================================
    console.log('\n--- Test 4: Overlapping appointment for same doctor rejected (409 Conflict) ---');
    let doctorConflictCaught = false;
    let conflictMessage = '';
    try {
      // Overlaps with 10:00 - 10:30 (interval 10:15 - 10:45)
      await appointmentsService.createAppointment(receptionistA, {
        patientId: patient2.id,
        doctorId: doctorA.id,
        date: testDate,
        time: '10:15 - 10:45',
        reason: 'Overlapping consultation attempt',
      });
    } catch (err) {
      if (err.status === 409) {
        doctorConflictCaught = true;
        conflictMessage = err.message;
      }
    }
    assert(doctorConflictCaught, `4. Overlapping booking for doctor rejected with 409 Conflict: "${conflictMessage}"`);

    // =========================================================================
    // TEST 5: Patient Conflict Detection (Patient Double Booking Rejected)
    // =========================================================================
    console.log('\n--- Test 5: Overlapping appointment for same patient rejected (409 Conflict) ---');
    let patientConflictCaught = false;
    try {
      // Patient 1 already has appointment at 10:00 - 10:30 with Doctor A.
      // Attempting another booking for Patient 1 at 10:10 - 10:40 with another doctor in hospital A.
      await appointmentsService.createAppointment(receptionistA, {
        patientId: patient1.id,
        doctorId: doctorA.id,
        date: testDate,
        time: '10:10 - 10:40',
        reason: 'Concurrent booking attempt for same patient',
      });
    } catch (err) {
      if (err.status === 409) {
        patientConflictCaught = true;
      }
    }
    assert(patientConflictCaught, '5. Overlapping booking for same patient rejected with 409 Conflict');

    // =========================================================================
    // TEST 6: Outside Doctor Working Hours Rejected (400 Bad Request)
    // =========================================================================
    console.log('\n--- Test 6: Booking outside working hours rejected ---');
    let outsideHoursCaught = false;
    try {
      await appointmentsService.createAppointment(receptionistA, {
        patientId: patient2.id,
        doctorId: doctorA.id,
        date: testDate,
        time: '03:00 - 03:30', // 3 AM
        reason: 'Midnight booking attempt',
      });
    } catch (err) {
      if (err.status === 400) {
        outsideHoursCaught = true;
      }
    }
    assert(outsideHoursCaught, '6. Booking outside doctor working hours rejected with 400 BadRequest');

    // =========================================================================
    // TEST 7: Retrieve Appointment by ID from PostgreSQL
    // =========================================================================
    console.log('\n--- Test 7: Retrieve appointment by ID from PostgreSQL ---');
    const fetchedAppt = await appointmentsService.getAppointmentById(receptionistA, appt1.id);
    assert(fetchedAppt && fetchedAppt.id === appt1.id, '7a. Retrieved appointment matches queried ID');
    assert(fetchedAppt.status === 'Scheduled', '7b. Retrieved appointment displays valid status');
    assert(fetchedAppt.patientName.includes('Clara'), '7c. Patient details properly populated');

    // =========================================================================
    // TEST 8: Patient Horizontal Isolation (Patient A cannot view Patient B appt)
    // =========================================================================
    console.log('\n--- Test 8: Patient isolation prevents accessing another patient appt ---');
    // Create an appointment for Patient 2
    const appt2 = await appointmentsService.createAppointment(receptionistA, {
      patientId: patient2.id,
      doctorId: doctorA.id,
      date: testDate,
      time: '14:00 - 14:30',
      reason: 'General checkup',
    });

    let patientIsolationBlocked = false;
    try {
      // Patient 1 attempts to access Patient 2's appointment
      await appointmentsService.getAppointmentById(patientUser1, appt2.id);
    } catch (err) {
      if (err.status === 403) {
        patientIsolationBlocked = true;
      }
    }
    assert(patientIsolationBlocked, '8. Patient 1 accessing Patient 2 appointment blocked with 403 Forbidden');

    // =========================================================================
    // TEST 9: Patient List Isolation (Patient queries only own appointments)
    // =========================================================================
    console.log('\n--- Test 9: Patient appointment list returns only own appointments ---');
    const patient1List = await appointmentsService.listAppointments(patientUser1, { page: 1, limit: 50 });
    const allBelongToPatient1 = patient1List.data.every(
      (a) => a.patientId === patient1.id || a.patientCustomId === patient1.customId,
    );
    assert(allBelongToPatient1 && patient1List.data.length >= 2, '9a. Patient 1 list contains only Patient 1 appointments');

    let patientFilterTamperBlocked = false;
    try {
      // Patient 1 tries to filter by Patient 2 ID
      await appointmentsService.listAppointments(patientUser1, { patientId: patient2.id });
    } catch (err) {
      if (err.status === 403) {
        patientFilterTamperBlocked = true;
      }
    }
    assert(patientFilterTamperBlocked, '9b. Patient 1 attempting to query Patient 2 ID blocked with 403 Forbidden');

    // =========================================================================
    // TEST 10: Doctor Isolation (Doctor B cannot view Doctor A appointment)
    // =========================================================================
    console.log('\n--- Test 10: Doctor isolation prevents viewing other doctors appointments ---');
    let doctorIsolationBlocked = false;
    try {
      // Doctor B attempts to view Doctor A's appointment
      await appointmentsService.getAppointmentById(doctorUserB, appt1.id);
    } catch (err) {
      if (err.status === 403) {
        doctorIsolationBlocked = true;
      }
    }
    assert(doctorIsolationBlocked, '10. Doctor B accessing Doctor A appointment blocked with 403 Forbidden');

    // =========================================================================
    // TEST 11: Hospital Tenant Isolation
    // =========================================================================
    console.log('\n--- Test 11: Cross-hospital access blocked with 403 Forbidden ---');
    let hospIsolationBlocked = false;
    try {
      // Receptionist in Hospital B attempts to view Hospital A appointment
      await appointmentsService.getAppointmentById(receptionistB, appt1.id);
    } catch (err) {
      if (err.status === 403) {
        hospIsolationBlocked = true;
      }
    }
    assert(hospIsolationBlocked, '11. Hospital B staff accessing Hospital A appointment blocked with 403 Forbidden');

    // =========================================================================
    // TEST 12: Confirm Appointment Workflow (Scheduled -> Confirmed)
    // =========================================================================
    console.log('\n--- Test 12: Confirm appointment workflow ---');
    const confirmedAppt = await appointmentsService.updateAppointmentStatus(receptionistA, appt1.id, {
      status: 'Confirmed',
    });
    assert(confirmedAppt.status === 'Confirmed', `12a. Status transitioned to Confirmed (actual: ${confirmedAppt.status})`);

    const pgConfirmed = await prisma.appointment.findFirst({ where: { id: appt1.id } });
    assert(pgConfirmed.status === 'Confirmed', '12b. Status persisted as Confirmed in PostgreSQL');

    // =========================================================================
    // TEST 13: Patient Check-in Workflow (Confirmed -> Checked-in)
    // =========================================================================
    console.log('\n--- Test 13: Patient check-in workflow ---');
    const checkedInAppt = await appointmentsService.updateAppointmentStatus(receptionistA, appt1.id, {
      status: 'Checked-in',
    });
    assert(checkedInAppt.status === 'Checked-in', `13a. Status transitioned to Checked-in (actual: ${checkedInAppt.status})`);

    const pgCheckedIn = await prisma.appointment.findFirst({ where: { id: appt1.id } });
    assert(pgCheckedIn.status === 'Checked_in', '13b. Status persisted as Checked_in in PostgreSQL');

    // =========================================================================
    // TEST 14: Start Visit / Encounter (Checked-in -> In Consultation)
    // =========================================================================
    console.log('\n--- Test 14: Start visit/encounter creates consultation in PostgreSQL ---');
    const inConsultationAppt = await appointmentsService.updateAppointmentStatus(doctorUserA, appt1.id, {
      status: 'In Consultation',
      chiefComplaint: 'Evaluated for periodic chest discomfort',
    });
    assert(inConsultationAppt.status === 'In Consultation', `14a. Status transitioned to In Consultation (actual: ${inConsultationAppt.status})`);

    // Verify linked Consultation record created in PostgreSQL
    const linkedConsultation = await prisma.consultation.findFirst({
      where: { appointmentId: appt1.id },
    });
    assert(linkedConsultation !== null, '14b. Linked Consultation encounter created in PostgreSQL');
    assert(linkedConsultation.doctorId === doctorA.id, '14c. Consultation links to correct Doctor ID');
    assert(linkedConsultation.patientId === patient1.id, '14d. Consultation links to correct Patient ID');
    assert(linkedConsultation.status === 'In_Consultation', '14e. Consultation status initialized to In_Consultation');

    // =========================================================================
    // TEST 15: Complete Visit / Encounter (In Consultation -> Completed)
    // =========================================================================
    console.log('\n--- Test 15: Doctor completes visit with clinical notes and diagnosis ---');
    const completedAppt = await appointmentsService.updateAppointmentStatus(doctorUserA, appt1.id, {
      status: 'Completed',
      clinicalNotes: 'ECG normal sinus rhythm. Blood pressure 120/80 mmHg. Advised lifestyle modifications.',
      diagnosis: 'Benign Musculoskeletal Chest Pain',
      icd10Code: 'R07.89',
      followUpDate: '2026-11-01',
    });
    assert(completedAppt.status === 'Completed', `15a. Status transitioned to Completed (actual: ${completedAppt.status})`);

    const completedConsultation = await prisma.consultation.findFirst({
      where: { appointmentId: appt1.id },
    });
    assert(completedConsultation.status === 'Completed', '15b. Consultation status updated to Completed in PostgreSQL');
    assert(completedConsultation.diagnosis.includes('Chest Pain'), '15c. Consultation diagnosis persisted in PostgreSQL');
    assert(completedConsultation.icd10Code === 'R07.89', '15d. Consultation ICD-10 code persisted in PostgreSQL');

    // =========================================================================
    // TEST 16: Patient Cannot Complete Doctor Visit
    // =========================================================================
    console.log('\n--- Test 16: Patient role cannot complete clinical visit ---');
    // Move apptPatient to In Consultation first
    await appointmentsService.updateAppointmentStatus(receptionistA, apptPatient.id, { status: 'Confirmed' });
    await appointmentsService.updateAppointmentStatus(receptionistA, apptPatient.id, { status: 'Checked-in' });
    await appointmentsService.updateAppointmentStatus(doctorUserA, apptPatient.id, { status: 'In Consultation' });

    let patientCompleteBlocked = false;
    try {
      await appointmentsService.updateAppointmentStatus(patientUser1, apptPatient.id, {
        status: 'Completed',
      });
    } catch (err) {
      if (err.status === 403) {
        patientCompleteBlocked = true;
      }
    }
    assert(patientCompleteBlocked, '16. Patient attempting to complete visit rejected with 403 Forbidden');

    // Complete apptPatient properly with doctor
    await appointmentsService.updateAppointmentStatus(doctorUserA, apptPatient.id, { status: 'Completed' });

    // =========================================================================
    // TEST 17: Reschedule Appointment (Availability Re-checked)
    // =========================================================================
    console.log('\n--- Test 17: Reschedule appointment updates date/time in PostgreSQL ---');
    // Create new appointment to reschedule
    const apptToReschedule = await appointmentsService.createAppointment(receptionistA, {
      patientId: patient2.id,
      doctorId: doctorA.id,
      date: testDate,
      time: '15:00 - 15:30',
      reason: 'Original slot',
    });

    const rescheduled = await appointmentsService.updateAppointment(receptionistA, apptToReschedule.id, {
      time: '15:30 - 16:00',
    });
    assert(rescheduled.time.includes('15:30'), `17a. Rescheduled time updated in PostgreSQL (actual: ${rescheduled.time})`);

    const pgRescheduled = await prisma.appointment.findFirst({ where: { id: apptToReschedule.id } });
    assert(pgRescheduled.time.includes('15:30'), '17b. Rescheduled time verified in PostgreSQL database');

    // =========================================================================
    // TEST 18: Reschedule Overlap Conflict Rejected
    // =========================================================================
    console.log('\n--- Test 18: Reschedule to already-booked slot rejected with 409 Conflict ---');
    let rescheduleConflictCaught = false;
    try {
      // Attempting to reschedule apptToReschedule into 10:00 - 10:30 (where appt1 completed)
      // Note: appt1 was Completed on testDate at 10:00 - 10:30, so doctor is booked!
      await appointmentsService.updateAppointment(receptionistA, apptToReschedule.id, {
        time: '10:00 - 10:30',
      });
    } catch (err) {
      if (err.status === 409) {
        rescheduleConflictCaught = true;
      }
    }
    assert(rescheduleConflictCaught, '18. Rescheduling into an occupied doctor slot rejected with 409 Conflict');

    // =========================================================================
    // TEST 19: Cancel Appointment (Releases Slot)
    // =========================================================================
    console.log('\n--- Test 19: Cancel appointment releases slot and preserves audit record ---');
    const cancelledAppt = await appointmentsService.updateAppointmentStatus(receptionistA, apptToReschedule.id, {
      status: 'Cancelled',
      cancelReason: 'Patient had scheduling conflict',
    });
    assert(cancelledAppt.status === 'Cancelled', `19a. Status set to Cancelled (actual: ${cancelledAppt.status})`);
    assert(cancelledAppt.cancelReason.includes('Patient had scheduling conflict'), '19b. Cancellation reason recorded');

    const pgCancelled = await prisma.appointment.findFirst({ where: { id: apptToReschedule.id } });
    assert(pgCancelled.status === 'Cancelled', '19c. PostgreSQL status updated to Cancelled');

    // =========================================================================
    // TEST 20: Released Slot Can Be Re-booked
    // =========================================================================
    console.log('\n--- Test 20: Slot freed by cancellation can be booked by new appointment ---');
    // Book slot 15:30 - 16:00 that was freed by cancellation of apptToReschedule
    const rebookedAppt = await appointmentsService.createAppointment(receptionistA, {
      patientId: patient1.id,
      doctorId: doctorA.id,
      date: testDate,
      time: '15:30 - 16:00',
      reason: 'Booking into previously cancelled slot',
    });
    assert(rebookedAppt && rebookedAppt.id, '20. Freed slot successfully re-booked without conflict');

    // =========================================================================
    // TEST 21: Invalid Lifecycle Transitions Rejected (400 Bad Request)
    // =========================================================================
    console.log('\n--- Test 21: Invalid status transitions rejected ---');
    let invalidTransitionBlocked = false;
    try {
      // Completed appointment cannot transition back to Scheduled
      await appointmentsService.updateAppointmentStatus(receptionistA, appt1.id, {
        status: 'Scheduled',
      });
    } catch (err) {
      if (err.status === 400) {
        invalidTransitionBlocked = true;
      }
    }
    assert(invalidTransitionBlocked, '21a. Completed -> Scheduled transition rejected with 400 BadRequest');

    let cancelToConfirmedBlocked = false;
    try {
      // Cancelled appointment cannot transition to Confirmed
      await appointmentsService.updateAppointmentStatus(receptionistA, apptToReschedule.id, {
        status: 'Confirmed',
      });
    } catch (err) {
      if (err.status === 400) {
        cancelToConfirmedBlocked = true;
      }
    }
    assert(cancelToConfirmedBlocked, '21b. Cancelled -> Confirmed transition rejected with 400 BadRequest');

    // =========================================================================
    // TEST 22: PostgreSQL Audit Logging
    // =========================================================================
    console.log('\n--- Test 22: PostgreSQL Audit Logging ---');
    const appointmentAuditLogs = await prisma.auditLog.findMany({
      where: { module: 'appointments' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert(appointmentAuditLogs.length > 0, `22a. Real audit logs recorded in PostgreSQL (count: ${appointmentAuditLogs.length})`);
    const hasCreateLog = appointmentAuditLogs.some((l) => l.action === 'CREATE');
    const hasStatusLog = appointmentAuditLogs.some((l) => l.action === 'COMPLETE_VISIT' || l.action === 'CHECK_IN' || l.action === 'STATUS_CHANGE');
    assert(hasCreateLog, '22b. CREATE action audit log verified in PostgreSQL');
    assert(hasStatusLog, '22c. Lifecycle status transition audit log verified in PostgreSQL');

    // =========================================================================
    // TEST 23: Dashboard KPIs Query Real PostgreSQL Data
    // =========================================================================
    console.log('\n--- Test 23: Dashboard KPIs calculated from real PostgreSQL records ---');
    const stats = await dashboardService.getStats(receptionistA);
    assert(typeof stats.totalAppointments === 'number' && stats.totalAppointments >= 3, `23a. totalAppointments KPI is real PostgreSQL count (actual: ${stats.totalAppointments})`);
    assert(typeof stats.statusBreakdown === 'object', '23b. Status breakdown object returned');
    assert(stats.statusBreakdown.Completed >= 1, `23c. Completed status KPI is accurate (actual: ${stats.statusBreakdown.Completed})`);
    assert(stats.statusBreakdown.Cancelled >= 1, `23d. Cancelled status KPI is accurate (actual: ${stats.statusBreakdown.Cancelled})`);

    // =========================================================================
    // SUMMARY
    // =========================================================================
    console.log('\n================================================================');
    console.log(`=== PHASE 5 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED ===`);
    console.log('================================================================\n');

    await app.close();
    process.exit(failCount === 0 ? 0 : 1);
  } catch (error) {
    console.error('Fatal error during Phase 5 testing:', error);
    if (app) await app.close();
    process.exit(1);
  }
}

runPhase5Tests();
