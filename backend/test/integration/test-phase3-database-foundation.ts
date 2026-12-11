import { PrismaClient, Prisma, UserRole, UserStatus, Gender, AppointmentStatus, AppointmentType } from '@prisma/client';
import { PrismaService } from '../../src/database/prisma.service';
import { TenantSafetyValidator } from '../../src/database/tenant-safety.validator';

interface TestResult {
  num: number;
  description: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function recordResult(num: number, description: string, passed: boolean, details?: string) {
  results.push({ num, description, passed, details });
  const statusStr = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[Test ${String(num).padStart(2, '0')}] ${statusStr}: ${description}`);
  if (details) {
    console.log(`         Details: ${details}`);
  }
}

async function cleanupTestData(prisma: PrismaClient) {
  try {
    const hospIds = ['test-p3-hosp-a', 'test-p3-hosp-b'];
    await prisma.appointment.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.doctorAvailability.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.doctor.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.patient.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.department.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.user.deleteMany({ where: { hospitalId: { in: hospIds } } });
    await prisma.hospital.deleteMany({ where: { id: { in: hospIds } } });
  } catch (err) {
    // Ignore cleanup errors on initial run
  }
}

async function runPhase3Tests() {
  console.log('========================================================================');
  console.log('PHASE 3: POSTGRESQL + PRISMA MULTI-TENANT DATABASE FOUNDATION TEST SUITE');
  console.log('========================================================================\n');

  const prismaService = new PrismaService();

  try {
    // -------------------------------------------------------------------------
    // TEST 1: PostgreSQL Connection / Prisma Initialization
    // -------------------------------------------------------------------------
    try {
      await prismaService.$connect();
      const rawRes = await prismaService.$queryRawUnsafe<any[]>('SELECT 1 as connected;');
      const isConnected = rawRes && rawRes.length > 0 && Number(rawRes[0].connected) === 1;
      recordResult(
        1,
        'PostgreSQL connection / Prisma initialization',
        isConnected,
        `Raw query 'SELECT 1' returned: ${JSON.stringify(rawRes)}`,
      );
    } catch (err: any) {
      recordResult(1, 'PostgreSQL connection / Prisma initialization', false, err.message);
    }

    // Clean up any residual data from previous runs
    await cleanupTestData(prismaService);

    // -------------------------------------------------------------------------
    // TEST 2: Prisma Client Initialization
    // -------------------------------------------------------------------------
    try {
      const modelsAvailable =
        Boolean(prismaService.hospital) &&
        Boolean(prismaService.department) &&
        Boolean(prismaService.patient) &&
        Boolean(prismaService.doctor) &&
        Boolean(prismaService.doctorAvailability) &&
        Boolean(prismaService.appointment) &&
        Boolean(prismaService.user);

      recordResult(
        2,
        'Prisma client initialization',
        modelsAvailable,
        'All 7 core models (hospital, department, patient, doctor, doctorAvailability, appointment, user) initialized',
      );
    } catch (err: any) {
      recordResult(2, 'Prisma client initialization', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 3: Create Hospital
    // -------------------------------------------------------------------------
    let hospA: any;
    try {
      hospA = await prismaService.hospital.create({
        data: {
          id: 'test-p3-hosp-a',
          code: 'HOSP-P3-A',
          name: 'Phase 3 Hospital Alpha',
          status: 'Active',
          address: '100 Medical Center Blvd',
          cityStateZip: 'New York, NY 10001',
          phone: '+1-555-0100',
          email: 'alpha@metrohealth.test',
        },
      });

      const retrieved = await prismaService.hospital.findUnique({ where: { id: hospA.id } });
      const passed = retrieved !== null && retrieved.code === 'HOSP-P3-A';
      recordResult(3, 'Create hospital', passed, `Created Hospital id: ${hospA.id}, code: ${hospA.code}`);
    } catch (err: any) {
      recordResult(3, 'Create hospital', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 4: Create Department
    // -------------------------------------------------------------------------
    let deptA: any;
    try {
      deptA = await prismaService.department.create({
        data: {
          id: 'test-p3-dept-cardio',
          hospitalId: 'test-p3-hosp-a',
          name: 'Cardiology Department',
          code: 'CARDIO',
          status: 'Active',
        },
      });

      const retrieved = await prismaService.department.findUnique({ where: { id: deptA.id } });
      const passed = retrieved !== null && retrieved.hospitalId === 'test-p3-hosp-a';
      recordResult(4, 'Create department', passed, `Created Department: ${deptA.name} in Hospital: ${deptA.hospitalId}`);
    } catch (err: any) {
      recordResult(4, 'Create department', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 5: Create Patient
    // -------------------------------------------------------------------------
    let patientA: any;
    try {
      patientA = await prismaService.patient.create({
        data: {
          id: 'test-p3-pat-01',
          customId: 'PAT-P3-001',
          hospitalId: 'test-p3-hosp-a',
          firstName: 'Alice',
          lastName: 'Smith',
          dateOfBirth: '1988-03-25',
          age: 36,
          gender: Gender.Female,
          phone: '+1-555-0199',
          email: 'alice.smith@example.test',
          address: '123 Pine St, New York',
          emergencyContactName: 'Bob Smith',
          emergencyContactPhone: '+1-555-0198',
        },
      });

      const retrieved = await prismaService.patient.findUnique({ where: { id: patientA.id } });
      const passed = retrieved !== null && retrieved.customId === 'PAT-P3-001';
      recordResult(5, 'Create patient', passed, `Created Patient ID: ${patientA.customId}, Name: ${patientA.firstName} ${patientA.lastName}`);
    } catch (err: any) {
      recordResult(5, 'Create patient', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 6: Create Doctor
    // -------------------------------------------------------------------------
    let doctorA: any;
    try {
      doctorA = await prismaService.doctor.create({
        data: {
          id: 'test-p3-doc-01',
          customId: 'DOC-P3-001',
          hospitalId: 'test-p3-hosp-a',
          departmentId: 'test-p3-dept-cardio',
          department: 'Cardiology',
          name: 'Dr. Robert Chen',
          specialization: 'Cardiology',
          qualification: 'MD, FACC',
          licenseNumber: 'LIC-P3-001',
          phone: '+1-555-0188',
          email: 'dr.chen@metrohealth.test',
          status: 'Active',
          consultationFee: 150.0,
        },
      });

      const retrieved = await prismaService.doctor.findUnique({
        where: { id: doctorA.id },
        include: { departmentRef: true },
      });
      const passed = retrieved !== null && retrieved.departmentRef?.code === 'CARDIO';
      recordResult(6, 'Create doctor', passed, `Created Doctor: ${doctorA.name}, Dept: ${retrieved?.departmentRef?.name}`);
    } catch (err: any) {
      recordResult(6, 'Create doctor', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 7: Create Availability
    // -------------------------------------------------------------------------
    let availA: any;
    try {
      availA = await prismaService.doctorAvailability.create({
        data: {
          id: 'test-p3-avail-01',
          hospitalId: 'test-p3-hosp-a',
          doctorId: 'test-p3-doc-01',
          workingDays: ['Monday', 'Tuesday', 'Wednesday'],
          startTime: '09:00',
          endTime: '17:00',
          slotDurationMinutes: 30,
          isAvailable: true,
        },
      });

      const retrieved = await prismaService.doctorAvailability.findUnique({ where: { id: availA.id } });
      const passed = retrieved !== null && retrieved.doctorId === 'test-p3-doc-01';
      recordResult(7, 'Create availability', passed, `Created Availability for Doctor: ${availA.doctorId} (${availA.startTime}-${availA.endTime})`);
    } catch (err: any) {
      recordResult(7, 'Create availability', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 8: Create Appointment
    // -------------------------------------------------------------------------
    let appointmentA: any;
    try {
      appointmentA = await prismaService.appointment.create({
        data: {
          id: 'test-p3-apt-01',
          customId: 'APT-P3-001',
          hospitalId: 'test-p3-hosp-a',
          patientId: 'test-p3-pat-01',
          doctorId: 'test-p3-doc-01',
          departmentId: 'test-p3-dept-cardio',
          date: '2026-11-15',
          time: '10:00 AM',
          startTime: '10:00',
          endTime: '10:30',
          status: AppointmentStatus.Scheduled,
          type: AppointmentType.General,
          reason: 'Routine cardiac evaluation',
        },
      });

      const retrieved = await prismaService.appointment.findUnique({ where: { id: appointmentA.id } });
      const passed = retrieved !== null && retrieved.status === AppointmentStatus.Scheduled;
      recordResult(8, 'Create appointment', passed, `Created Appointment id: ${appointmentA.id}, status: ${appointmentA.status}`);
    } catch (err: any) {
      recordResult(8, 'Create appointment', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 9: Valid Hospital Relationship
    // -------------------------------------------------------------------------
    try {
      const fullApt = await prismaService.appointment.findUnique({
        where: { id: 'test-p3-apt-01' },
        include: {
          hospital: true,
          patient: true,
          doctor: true,
          departmentRef: true,
        },
      });

      const isValid =
        fullApt !== null &&
        fullApt.hospitalId === 'test-p3-hosp-a' &&
        fullApt.patient.hospitalId === 'test-p3-hosp-a' &&
        fullApt.doctor.hospitalId === 'test-p3-hosp-a' &&
        fullApt.departmentRef?.hospitalId === 'test-p3-hosp-a';

      recordResult(
        9,
        'Valid hospital relationship',
        isValid,
        'All relations (hospital, patient, doctor, department) strictly match tenant hospitalId test-p3-hosp-a',
      );
    } catch (err: any) {
      recordResult(9, 'Valid hospital relationship', false, err.message);
    }

    // -------------------------------------------------------------------------
    // Setup Hospital B for cross-tenant boundary validation
    // -------------------------------------------------------------------------
    await prismaService.hospital.create({
      data: {
        id: 'test-p3-hosp-b',
        code: 'HOSP-P3-B',
        name: 'Phase 3 Hospital Beta',
        status: 'Active',
      },
    });

    const patientB = await prismaService.patient.create({
      data: {
        id: 'test-p3-pat-02',
        customId: 'PAT-P3-002',
        hospitalId: 'test-p3-hosp-b',
        firstName: 'Bob',
        lastName: 'Johnson',
        dateOfBirth: '1975-08-10',
        age: 49,
        gender: Gender.Male,
        phone: '+1-555-0299',
        address: '456 Elm St, New York',
        emergencyContactName: 'Carol Johnson',
        emergencyContactPhone: '+1-555-0298',
      },
    });

    const doctorB = await prismaService.doctor.create({
      data: {
        id: 'test-p3-doc-02',
        customId: 'DOC-P3-002',
        hospitalId: 'test-p3-hosp-b',
        name: 'Dr. Diana Prince',
        department: 'Pediatrics',
        specialization: 'Pediatrics',
        qualification: 'MD',
        licenseNumber: 'LIC-P3-002',
        phone: '+1-555-0288',
        email: 'dr.prince@hospitalb.test',
        status: 'Active',
      },
    });

    const deptB = await prismaService.department.create({
      data: {
        id: 'test-p3-dept-peds',
        hospitalId: 'test-p3-hosp-b',
        name: 'Pediatrics Department',
        code: 'PEDIATRICS',
        status: 'Active',
      },
    });

    // -------------------------------------------------------------------------
    // TEST 10: Invalid Cross-Hospital Patient Relationship
    // -------------------------------------------------------------------------
    try {
      let threwViolation = false;
      try {
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'test-p3-hosp-a',
          patientHospitalId: patientB.hospitalId,
          doctorHospitalId: 'test-p3-hosp-a',
          departmentHospitalId: 'test-p3-hosp-a',
        });
      } catch (validationErr: any) {
        threwViolation = true;
      }

      recordResult(
        10,
        'Invalid cross-hospital patient relationship',
        threwViolation,
        `Prevented booking appointment in Hospital A for patient belonging to Hospital B (${patientB.hospitalId})`,
      );
    } catch (err: any) {
      recordResult(10, 'Invalid cross-hospital patient relationship', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 11: Invalid Cross-Hospital Doctor Relationship
    // -------------------------------------------------------------------------
    try {
      let threwViolation = false;
      try {
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'test-p3-hosp-a',
          patientHospitalId: 'test-p3-hosp-a',
          doctorHospitalId: doctorB.hospitalId,
          departmentHospitalId: 'test-p3-hosp-a',
        });
      } catch (validationErr: any) {
        threwViolation = true;
      }

      recordResult(
        11,
        'Invalid cross-hospital doctor relationship',
        threwViolation,
        `Prevented booking appointment in Hospital A with doctor belonging to Hospital B (${doctorB.hospitalId})`,
      );
    } catch (err: any) {
      recordResult(11, 'Invalid cross-hospital doctor relationship', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 12: Invalid Cross-Hospital Department Relationship
    // -------------------------------------------------------------------------
    try {
      let threwViolation = false;
      try {
        TenantSafetyValidator.validateDoctorDepartmentConsistency({
          doctorHospitalId: 'test-p3-hosp-a',
          departmentHospitalId: deptB.hospitalId,
        });
      } catch (validationErr: any) {
        threwViolation = true;
      }

      recordResult(
        12,
        'Invalid cross-hospital department relationship',
        threwViolation,
        `Prevented assigning Hospital A doctor to Hospital B department (${deptB.hospitalId})`,
      );
    } catch (err: any) {
      recordResult(12, 'Invalid cross-hospital department relationship', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 13: Duplicate Department Code Within Same Hospital
    // -------------------------------------------------------------------------
    try {
      let duplicateCaught = false;
      try {
        await prismaService.department.create({
          data: {
            id: 'test-p3-dept-cardio-dup',
            hospitalId: 'test-p3-hosp-a',
            name: 'Another Cardiology',
            code: 'CARDIO', // Already exists in test-p3-hosp-a
            status: 'Active',
          },
        });
      } catch (prismaErr: any) {
        if (prismaErr instanceof Prisma.PrismaClientKnownRequestError && prismaErr.code === 'P2002') {
          duplicateCaught = true;
        } else if (prismaErr.message && prismaErr.message.includes('Unique constraint failed')) {
          duplicateCaught = true;
        }
      }

      recordResult(
        13,
        'Duplicate department code within same hospital',
        duplicateCaught,
        'Prisma unique constraint P2002 rejected duplicate department code CARDIO in hospital test-p3-hosp-a',
      );
    } catch (err: any) {
      recordResult(13, 'Duplicate department code within same hospital', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 14: Same Department Code Across Different Hospitals
    // -------------------------------------------------------------------------
    try {
      const deptB_cardio = await prismaService.department.create({
        data: {
          id: 'test-p3-dept-cardio-b',
          hospitalId: 'test-p3-hosp-b', // Different hospital
          name: 'Cardiology at Hospital B',
          code: 'CARDIO', // Same code!
          status: 'Active',
        },
      });

      const allowed = deptB_cardio !== null && deptB_cardio.code === 'CARDIO' && deptB_cardio.hospitalId === 'test-p3-hosp-b';
      recordResult(
        14,
        'Same department code across different hospitals',
        allowed,
        'Composite unique index (hospitalId, code) correctly permits identical code across different hospital tenants',
      );
    } catch (err: any) {
      recordResult(14, 'Same department code across different hospitals', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 15: User Hospital Isolation
    // -------------------------------------------------------------------------
    try {
      const userA = await prismaService.user.create({
        data: {
          id: 'test-p3-user-admin-a',
          name: 'Admin Alpha',
          email: 'admin.alpha@p3test.com',
          passwordHash: '$2b$10$hashedpasswordforexample',
          role: UserRole.hospital_admin,
          status: UserStatus.Active,
          hospitalId: 'test-p3-hosp-a',
        },
      });

      const userB = await prismaService.user.create({
        data: {
          id: 'test-p3-user-admin-b',
          name: 'Admin Beta',
          email: 'admin.beta@p3test.com',
          passwordHash: '$2b$10$hashedpasswordforexample',
          role: UserRole.hospital_admin,
          status: UserStatus.Active,
          hospitalId: 'test-p3-hosp-b',
        },
      });

      const usersForHospA = await prismaService.user.findMany({
        where: { hospitalId: 'test-p3-hosp-a' },
      });

      const hasUserA = usersForHospA.some((u) => u.id === userA.id);
      const hasUserB = usersForHospA.some((u) => u.id === userB.id);
      const isIsolated = hasUserA && !hasUserB;

      recordResult(
        15,
        'User hospital isolation',
        isIsolated,
        `Hospital A query found ${usersForHospA.length} users; User B strictly excluded`,
      );
    } catch (err: any) {
      recordResult(15, 'User hospital isolation', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 16: RLS Blocks Cross-Hospital Access
    // -------------------------------------------------------------------------
    try {
      const rlsResultHospA = await prismaService.withTenantContext(
        { hospitalId: 'test-p3-hosp-a', role: 'hospital_admin' },
        async (tx) => {
          return tx.$queryRawUnsafe<any[]>(
            `SELECT id, "hospitalId", code FROM departments WHERE code = 'CARDIO' ORDER BY id ASC;`,
          );
        },
      );

      const seesOnlyHospA =
        rlsResultHospA.length === 1 && rlsResultHospA[0].hospitalId === 'test-p3-hosp-a';

      recordResult(
        16,
        'RLS blocks cross-hospital access',
        seesOnlyHospA,
        `PostgreSQL RLS filtered results to 1 record belonging strictly to test-p3-hosp-a (Hosp B filtered out)`,
      );
    } catch (err: any) {
      recordResult(16, 'RLS blocks cross-hospital access', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 17: Super Admin Permitted Global Access
    // -------------------------------------------------------------------------
    try {
      const rlsResultSuperAdmin = await prismaService.withTenantContext(
        { role: 'SUPER_ADMIN' },
        async (tx) => {
          return tx.$queryRawUnsafe<any[]>(
            `SELECT id, "hospitalId", code FROM departments WHERE code = 'CARDIO' ORDER BY id ASC;`,
          );
        },
      );

      const seesBoth =
        rlsResultSuperAdmin.length >= 2 &&
        rlsResultSuperAdmin.some((d) => d.hospitalId === 'test-p3-hosp-a') &&
        rlsResultSuperAdmin.some((d) => d.hospitalId === 'test-p3-hosp-b');

      recordResult(
        17,
        'Super Admin permitted global access',
        seesBoth,
        `SUPER_ADMIN context successfully bypassed tenant filter, seeing ${rlsResultSuperAdmin.length} departments across multiple hospitals`,
      );
    } catch (err: any) {
      recordResult(17, 'Super Admin permitted global access', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 18: Hospital Admin Restricted to Own Hospital
    // -------------------------------------------------------------------------
    try {
      const rlsResultHospB = await prismaService.withTenantContext(
        { hospitalId: 'test-p3-hosp-b', role: 'hospital_admin' },
        async (tx) => {
          return tx.$queryRawUnsafe<any[]>(
            `SELECT id, "hospitalId", code FROM departments WHERE code = 'CARDIO' ORDER BY id ASC;`,
          );
        },
      );

      const seesOnlyHospB =
        rlsResultHospB.length === 1 && rlsResultHospB[0].hospitalId === 'test-p3-hosp-b';

      recordResult(
        18,
        'Hospital Admin restricted to own hospital',
        seesOnlyHospB,
        `Hospital B admin context strictly restricted to Hospital B departments (returned: ${rlsResultHospB[0]?.id})`,
      );
    } catch (err: any) {
      recordResult(18, 'Hospital Admin restricted to own hospital', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 19: Transaction Rollback
    // -------------------------------------------------------------------------
    try {
      let rollbackOccurred = false;
      const rollbackTestId = 'test-p3-dept-rollback';

      try {
        await prismaService.$transaction(async (tx) => {
          await tx.department.create({
            data: {
              id: rollbackTestId,
              hospitalId: 'test-p3-hosp-a',
              name: 'Temporary Department To Rollback',
              code: 'ROLLBACK_DEPT',
              status: 'Active',
            },
          });
          // Intentionally throw error to force rollback
          throw new Error('Simulated atomic failure during complex operation');
        });
      } catch (txErr: any) {
        if (txErr.message.includes('Simulated atomic failure')) {
          rollbackOccurred = true;
        }
      }

      const checkExisted = await prismaService.department.findUnique({
        where: { id: rollbackTestId },
      });

      const successfulRollback = rollbackOccurred && checkExisted === null;

      recordResult(
        19,
        'Transaction rollback',
        successfulRollback,
        'Transaction atomic abort successfully ensured uncommitted record was not written to PostgreSQL',
      );
    } catch (err: any) {
      recordResult(19, 'Transaction rollback', false, err.message);
    }

    // -------------------------------------------------------------------------
    // TEST 20: Database Restart/Reconnect
    // -------------------------------------------------------------------------
    try {
      await prismaService.$disconnect();
      await prismaService.$connect();
      const reconnectRes = await prismaService.$queryRawUnsafe<any[]>('SELECT 1 as reconnected;');
      const reconnected =
        reconnectRes && reconnectRes.length > 0 && Number(reconnectRes[0].reconnected) === 1;

      recordResult(
        20,
        'Database restart/reconnect',
        reconnected,
        'Prisma client successfully disconnected and reconnected to PostgreSQL instance cleanly',
      );
    } catch (err: any) {
      recordResult(20, 'Database restart/reconnect', false, err.message);
    }

    // Clean up test data after execution
    await cleanupTestData(prismaService);
    await prismaService.$disconnect();

    // -------------------------------------------------------------------------
    // Summary
    // -------------------------------------------------------------------------
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log('\n========================================================================');
    console.log(`TEST RESULTS: ${passedCount} passed, ${failedCount} failed (${results.length} total)`);
    console.log('========================================================================');

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (fatalErr: any) {
    console.error('Fatal test runner exception:', fatalErr);
    process.exit(1);
  }
}

runPhase3Tests();
