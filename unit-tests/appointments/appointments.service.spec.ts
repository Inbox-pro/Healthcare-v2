import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AppointmentsService, toPrismaStatus, fromPrismaStatus, toPrismaType, fromPrismaType } from '../../backend/src/appointments/appointments.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';
import { AppointmentStatus as PrismaAppointmentStatus, AppointmentType as PrismaAppointmentType } from '@prisma/client';

describe('AppointmentsService (Unit)', () => {
  let service: AppointmentsService;
  let mockPrisma: any;
  let mockOwnershipService: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    mockOwnershipService = {
      isDoctorAssignedToPatient: jest.fn().mockResolvedValue(true),
      isPatientOwner: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<AppointmentsService>(AppointmentsService);
  });

  describe('Enum helpers', () => {
    it('toPrismaStatus maps string status to Prisma enum', () => {
      expect(toPrismaStatus('Scheduled')).toBe(PrismaAppointmentStatus.Scheduled);
      expect(toPrismaStatus('In Consultation')).toBe(PrismaAppointmentStatus.In_Consultation);
      expect(toPrismaStatus('checked-in')).toBe(PrismaAppointmentStatus.Checked_in);
      expect(toPrismaStatus('completed')).toBe(PrismaAppointmentStatus.Completed);
    });

    it('fromPrismaStatus formats Prisma enum to canonical display string', () => {
      expect(fromPrismaStatus(PrismaAppointmentStatus.In_Consultation)).toBe('In Consultation');
      expect(fromPrismaStatus(PrismaAppointmentStatus.Checked_in)).toBe('Checked-in');
      expect(fromPrismaStatus(PrismaAppointmentStatus.No_show)).toBe('No-show');
    });

    it('toPrismaType maps string type to Prisma enum', () => {
      expect(toPrismaType('General')).toBe(PrismaAppointmentType.General);
      expect(toPrismaType('Follow-up')).toBe(PrismaAppointmentType.Follow_up);
      expect(toPrismaType('Emergency')).toBe(PrismaAppointmentType.Emergency);
      expect(toPrismaType('Telehealth')).toBe(PrismaAppointmentType.Telehealth);
    });

    it('fromPrismaType formats Prisma enum to user friendly display string', () => {
      expect(fromPrismaType(PrismaAppointmentType.Follow_up)).toBe('Follow-up');
      expect(fromPrismaType(PrismaAppointmentType.Routine_Checkup)).toBe('Routine Checkup');
    });
  });

  describe('listAppointments', () => {
    it('should list appointments with tenant scoping and return paginated data', async () => {
      const mockList = [
        {
          id: 'apt-1',
          customId: 'APT-1001',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          hospitalId: 'hosp-1',
          status: PrismaAppointmentStatus.Scheduled,
          type: PrismaAppointmentType.General,
          appointmentDate: new Date('2026-11-10T10:00:00Z'),
        },
      ];
      mockPrisma.appointment.findMany.mockResolvedValue(mockList);
      mockPrisma.appointment.count.mockResolvedValue(1);

      const currentUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listAppointments(currentUser, { page: 1, limit: 10 } as any);

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.pagination.total).toBe(1);
    });

    it('should scope doctor role to view only their assigned appointments', async () => {
      mockPrisma.appointment.findMany.mockResolvedValue([]);
      mockPrisma.appointment.count.mockResolvedValue(0);

      const currentUser = { id: 'usr-doc', role: 'doctor', doctorId: 'doc-77', hospitalId: 'hosp-1' };
      await service.listAppointments(currentUser, { page: 1, limit: 10 } as any);

      expect(mockPrisma.appointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([{ doctorId: 'doc-77' }]),
          }),
        }),
      );
    });

    // Performance regression: each relation is a separate sequential DB round trip.
    it('loads only the patient and doctor fields the list needs, and no consultations', async () => {
      mockPrisma.appointment.findMany.mockResolvedValue([]);
      mockPrisma.appointment.count.mockResolvedValue(0);

      await service.listAppointments({ id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' }, { page: 1, limit: 15 } as any);

      const args = mockPrisma.appointment.findMany.mock.calls[0][0];
      expect(args.include).toEqual({
        patient: { select: { customId: true, firstName: true, lastName: true } },
        doctor: { select: { customId: true, name: true, department: true } },
      });
      expect(args.where).toEqual(expect.objectContaining({ hospitalId: 'hosp-1' }));
    });

    it('still fills patient and doctor display fields from the relations when columns are empty', async () => {
      mockPrisma.appointment.findMany.mockResolvedValue([
        {
          id: 'apt-2', patientId: 'pat-1', doctorId: 'doc-1', hospitalId: 'hosp-1', date: '2026-01-01', time: '09:00',
          status: PrismaAppointmentStatus.Scheduled, type: PrismaAppointmentType.General,
          patientName: null, patientCustomId: null, doctorName: null, departmentName: null,
          patient: { customId: 'PT-1', firstName: 'Test', lastName: 'Dummy' },
          doctor: { customId: 'DR-1', name: 'Dr Test', department: 'General' },
        },
      ]);
      mockPrisma.appointment.count.mockResolvedValue(1);

      const result = await service.listAppointments({ id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' }, { page: 1, limit: 15 } as any);

      expect(result.data[0]).toMatchObject({
        patientCustomId: 'PT-1', patientName: 'Test Dummy',
        doctorCustomId: 'DR-1', doctorName: 'Dr Test', department: 'General',
        consultations: [],
      });
    });
  });

  describe('getAppointmentById', () => {
    it('should return appointment when found and authorized', async () => {
      const aptData = {
        id: 'apt-1',
        customId: 'APT-1001',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        hospitalId: 'hosp-1',
        status: PrismaAppointmentStatus.Scheduled,
      };
      mockPrisma.appointment.findFirst.mockResolvedValue(aptData);

      const currentUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getAppointmentById(currentUser, 'apt-1');

      expect(result).toBeDefined();
      expect(result.id).toBe('apt-1');
    });

    it('should throw NotFoundException if appointment does not exist', async () => {
      mockPrisma.appointment.findFirst.mockResolvedValue(null);

      const currentUser = { id: 'admin-1', role: 'super_admin' };
      await expect(service.getAppointmentById(currentUser, 'non-existent')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital appointment access', async () => {
      const aptData = {
        id: 'apt-1',
        customId: 'APT-1001',
        hospitalId: 'hosp-OTHER',
      };
      mockPrisma.appointment.findFirst.mockResolvedValue(aptData);

      const currentUser = { id: 'nurse-1', role: 'nurse', hospitalId: 'hosp-MINE' };
      await expect(service.getAppointmentById(currentUser, 'apt-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createAppointment', () => {
    it('should throw NotFoundException if doctor does not exist', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({
        id: 'pat-1',
        customId: 'P-1',
        hospitalId: 'hosp-1',
        isActive: true,
      });
      mockPrisma.doctor.findFirst.mockResolvedValue(null);

      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createAppointment(currentUser, {
          patientId: 'pat-1',
          doctorId: 'doc-999',
          date: '2026-12-01',
          time: '10:00',
        } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should successfully schedule an appointment with valid doctor and patient', async () => {
      const doctor = {
        id: 'doc-1',
        name: 'Dr. John Watson',
        hospitalId: 'hosp-1',
        departmentId: 'dept-1',
        isActive: true,
        isBlocked: false,
      };
      const patient = {
        id: 'pat-1',
        customId: 'P-1',
        firstName: 'Sherlock',
        lastName: 'Holmes',
        hospitalId: 'hosp-1',
        isActive: true,
      };
      const createdApt = {
        id: 'apt-new',
        customId: 'APT-2026',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        hospitalId: 'hosp-1',
        status: PrismaAppointmentStatus.Scheduled,
        type: PrismaAppointmentType.General,
      };

      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.appointment.create.mockResolvedValue(createdApt);
      mockPrisma.appointment.findMany.mockResolvedValue([]);

      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.createAppointment(currentUser, {
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: '2026-12-01',
        time: '10:00',
        type: 'General',
      } as any);

      expect(result).toBeDefined();
      expect(result.id).toBe('apt-new');
    });

    describe('regressions: failures must not be hidden', () => {
      const doctor = { id: 'doc-1', name: 'Dr. John Watson', hospitalId: 'hosp-1', departmentId: 'dept-1', isActive: true, isBlocked: false };
      const patient = { id: 'pat-1', customId: 'P-1', firstName: 'Sherlock', lastName: 'Holmes', hospitalId: 'hosp-1', isActive: true };
      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const dto = { patientId: 'pat-1', doctorId: 'doc-1', date: '2026-12-01', time: '10:00', type: 'General' } as any;

      beforeEach(() => {
        mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
        mockPrisma.patient.findFirst.mockResolvedValue(patient);
      });

      it('should abort booking when the overlap check query fails (no double-booking)', async () => {
        mockPrisma.appointment.findMany.mockRejectedValue(new Error('overlap query failed'));

        await expect(service.createAppointment(currentUser, dto)).rejects.toThrow('overlap query failed');
        expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
      });

      it('should propagate a failed insert instead of returning an unsaved appointment', async () => {
        mockPrisma.appointment.findMany.mockResolvedValue([]);
        mockPrisma.appointment.create.mockRejectedValue(new Error('insert failed'));

        await expect(service.createAppointment(currentUser, dto)).rejects.toThrow('insert failed');
      });
    });
  });

  describe('updateAppointmentStatus', () => {
    it('should update appointment status when valid', async () => {
      const existing = {
        id: 'apt-1',
        doctorId: 'doc-1',
        hospitalId: 'hosp-1',
        status: PrismaAppointmentStatus.Scheduled,
      };
      mockPrisma.appointment.findFirst.mockResolvedValue(existing);
      mockPrisma.appointment.update.mockResolvedValue({
        ...existing,
        status: PrismaAppointmentStatus.In_Consultation,
      });

      const currentUser = { id: 'doc-1', doctorId: 'doc-1', role: 'doctor', hospitalId: 'hosp-1' };
      const result = await service.updateAppointmentStatus(currentUser, 'apt-1', {
        status: 'In Consultation',
      } as any);

      expect(result).toBeDefined();
      expect(mockPrisma.appointment.update).toHaveBeenCalled();
    });
  });
  describe('createAppointment: availability rules and booking lock', () => {
    const doctor = { id: 'doc-1', name: 'Dr. John Watson', hospitalId: 'hosp-1', departmentId: 'dept-1', isActive: true, isBlocked: false };
    const patient = { id: 'pat-1', customId: 'P-1', firstName: 'Sherlock', lastName: 'Holmes', hospitalId: 'hosp-1', isActive: true };
    const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
    // 2026-12-01 is a Tuesday.
    const dto = { patientId: 'pat-1', doctorId: 'doc-1', date: '2026-12-01', time: '10:00', type: 'General' } as any;
    const schedule = (overrides: any = {}) => ({
      doctorId: 'doc-1',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      startTime: '09:00',
      endTime: '17:00',
      isAvailable: true,
      isBlocked: false,
      maxDailyPatients: 30,
      leaveDates: [],
      ...overrides,
    });
    const booked = (time: string) => ({ id: `apt-${time}`, time, startTime: time, endTime: null });

    beforeEach(() => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.appointment.findMany.mockResolvedValue([]);
      mockPrisma.appointment.count.mockResolvedValue(0);
      mockPrisma.appointment.create.mockImplementation(async ({ data }: any) => ({ id: 'apt-new', ...data }));
    });

    it.each([
      ['marked unavailable', { isAvailable: false }, /currently unavailable/],
      ['blocked in the schedule', { isBlocked: true, blockReason: 'Audit' }, /unavailable: Audit/],
      ['on leave that day', { leaveDates: [{ startDate: '2026-11-30', endDate: '2026-12-02', reason: 'Conference' }] }, /leave.*Conference/],
    ])('refuses a doctor %s', async (_label, overrides, message) => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule(overrides));
      await expect(service.createAppointment(currentUser, dto)).rejects.toThrow(message);
      expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
    });

    it('refuses a booking once the daily patient limit is reached', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule({ maxDailyPatients: 2 }));
      mockPrisma.appointment.findMany.mockResolvedValue([booked('14:00'), booked('15:00')]);
      await expect(service.createAppointment(currentUser, dto)).rejects.toThrow(/daily limit of 2/);
      expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
    });

    it('books when leave is on another day and the limit is not reached', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(
        schedule({ maxDailyPatients: 2, leaveDates: [{ startDate: '2026-12-05', endDate: '2026-12-06', reason: 'Off' }] }),
      );
      mockPrisma.appointment.findMany.mockResolvedValue([booked('14:00')]);
      await expect(service.createAppointment(currentUser, dto)).resolves.toMatchObject({ id: 'apt-new' });
    });

    it('aborts when the schedule lookup fails instead of skipping the checks', async () => {
      mockPrisma.doctorAvailability.findFirst.mockRejectedValue(new Error('schedule lookup failed'));
      await expect(service.createAppointment(currentUser, dto)).rejects.toThrow('schedule lookup failed');
      expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
    });

    it('locks the doctor-day and patient-day before checking, inside one transaction', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule());
      const order: string[] = [];
      mockPrisma.$executeRaw.mockImplementation(async (_sql: any, key: string) => {
        order.push(`lock ${key}`);
        return 1;
      });
      mockPrisma.appointment.findMany.mockImplementation(async () => {
        order.push('check');
        return [];
      });
      mockPrisma.appointment.create.mockImplementation(async ({ data }: any) => {
        order.push('insert');
        return { id: 'apt-new', ...data };
      });

      await service.createAppointment(currentUser, dto);

      expect(mockPrisma.withTenantContext).toHaveBeenCalledTimes(1);
      expect(order).toEqual([
        'lock appointment:doctor:doc-1:2026-12-01',
        'lock appointment:patient:pat-1:2026-12-01',
        'check',
        'check',
        'insert',
      ]);
    });

    it('uses the count taken under the lock for the token number, and fails if it cannot', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule());
      mockPrisma.appointment.count.mockResolvedValue(4);
      await service.createAppointment(currentUser, dto);
      expect(mockPrisma.appointment.create.mock.calls[0][0].data.tokenNumber).toBe(5);

      mockPrisma.appointment.create.mockClear();
      mockPrisma.appointment.count.mockRejectedValue(new Error('count failed'));
      await expect(service.createAppointment(currentUser, dto)).rejects.toThrow('count failed');
      expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
    });
  });
});
