import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DoctorAvailabilityService } from '../../backend/src/doctor-availability/doctor-availability.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('DoctorAvailabilityService (Unit)', () => {
  let service: DoctorAvailabilityService;
  let mockPrisma: any;

  const admin = { id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const doctor = { id: 'doc-1', customId: 'DOC-1', name: 'Dr. Who', hospitalId: 'hosp-a', departmentId: 'dep-1' };
  // 2099-01-05 is a Monday, safely in the future.
  const FUTURE_MONDAY = '2099-01-05';
  const schedule = {
    id: 'av-1',
    doctorId: 'doc-1',
    workingDays: ['Monday'],
    startTime: '09:00',
    endTime: '10:00',
    slotDurationMinutes: 30,
    isAvailable: true,
    isBlocked: false,
    isActive: true,
    leaveDates: [],
    maxDailyPatients: 20,
  };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    const module: TestingModule = await Test.createTestingModule({
      providers: [DoctorAvailabilityService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(DoctorAvailabilityService);
  });

  describe('access control', () => {
    it('should throw NotFound for an unknown doctor', async () => {
      await expect(service.getAvailability(admin, 'missing')).rejects.toThrow(NotFoundException);
    });

    it('should forbid a hospital admin from another hospital', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctor, hospitalId: 'hosp-b' });
      await expect(service.getAvailability(admin, 'doc-1')).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a doctor from editing another doctor schedule', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      const otherDoctor = { id: 'u-2', role: 'doctor', hospitalId: 'hosp-a', doctorId: 'doc-2' };
      await expect(
        service.setAvailability(otherDoctor, 'doc-1', { workingDays: ['Monday'] } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a receptionist from editing', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      const receptionist = { id: 'u-3', role: 'receptionist', hospitalId: 'hosp-a' };
      await expect(
        service.updateAvailability(receptionist, 'doc-1', { isAvailable: false } as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getAvailability', () => {
    it('should map stored columns to the API shape', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue({
        ...schedule,
        leaveDates: [{ startDate: '2099-02-01', endDate: '2099-02-03', reason: 'Conference' }],
      });

      const result = await service.getAvailability(admin, 'doc-1');

      expect(result.configured).toBe(true);
      expect(result.appointmentCapacity).toBe(20);
      expect(result.leaves).toHaveLength(1);
      expect(result._id).toBe('av-1');
    });

    it('should report an unconfigured schedule without inventing defaults', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      const result = await service.getAvailability(admin, 'doc-1');
      expect(result.configured).toBe(false);
      expect(result.workingDays).toEqual([]);
    });
  });

  describe('getAvailableSlots', () => {
    it('should reject an invalid date', async () => {
      await expect(service.getAvailableSlots(admin, 'doc-1', '2099-02-30')).rejects.toThrow(BadRequestException);
    });

    it('should mark booked slots from PostgreSQL appointments', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule);
      mockPrisma.appointment.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '09:30' }]);

      const result = await service.getAvailableSlots(admin, 'doc-1', FUTURE_MONDAY);

      expect(result.slots.map((s) => [s.startTime, s.isBooked])).toEqual([
        ['09:00', true],
        ['09:30', false],
      ]);
      expect(mockPrisma.appointment.findMany.mock.calls[0][0].where).toMatchObject({
        doctorId: 'doc-1',
        date: FUTURE_MONDAY,
      });
    });

    it('should not show slots as free when the booking lookup fails', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule);
      mockPrisma.appointment.findMany.mockRejectedValue(new Error('db down'));

      await expect(service.getAvailableSlots(admin, 'doc-1', FUTURE_MONDAY)).rejects.toThrow('db down');
    });
  });

  describe('setAvailability', () => {
    it('should upsert by doctor and store capacity and leaves in their columns', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);

      const result = await service.setAvailability(admin, 'doc-1', {
        workingDays: ['Monday'],
        startTime: ' 09:00 ',
        endTime: '17:00',
        appointmentCapacity: 15,
        leaves: [{ startDate: '2099-02-01', endDate: '2099-02-02', reason: 'Leave', type: 'Personal' }],
      } as any);

      const args = mockPrisma.doctorAvailability.upsert.mock.calls[0][0];
      expect(args.where).toEqual({ doctorId: 'doc-1' });
      expect(args.update.maxDailyPatients).toBe(15);
      expect(args.update.startTime).toBe('09:00');
      expect(args.update.isActive).toBe(true);
      expect(args.create.hospitalId).toBe('hosp-a');
      expect(args.create.leaveDates).toHaveLength(1);
      expect(result.appointmentCapacity).toBe(15);
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });
  });

  describe('deactivateAvailability', () => {
    it('should throw NotFound when no schedule exists', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      await expect(service.deactivateAvailability(admin, 'doc-1')).rejects.toThrow(NotFoundException);
    });
  });
});

describe('DoctorAvailabilityService hardening', () => {
  const {
    nowInTimeZone,
    parseClockMinutes,
  } = require('../../backend/src/doctor-availability/doctor-availability.service');

  let service: DoctorAvailabilityService;
  let mockPrisma: any;

  const doctor = { id: 'doc-1', customId: 'DOC-1', name: 'Dr. A', hospitalId: 'hosp-a', departmentId: 'dep-1' };
  const FUTURE_MONDAY = '2099-01-05';
  const schedule = {
    id: 'av-1',
    doctorId: 'doc-1',
    workingDays: ['Monday'],
    startTime: '09:00',
    endTime: '10:00',
    slotDurationMinutes: 30,
    isAvailable: true,
    isBlocked: false,
    isActive: true,
    leaveDates: [],
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new DoctorAvailabilityService(mockPrisma);
  });

  describe('cross-hospital access (every role, fail closed)', () => {
    it.each(['receptionist', 'patient', 'nurse', 'doctor'])('%s cannot read another hospital doctor', async (role) => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      const user = { id: 'u', role, hospitalId: 'hosp-b', doctorId: 'doc-1' };
      await expect(service.getAvailability(user, 'doc-1')).rejects.toThrow(ForbiddenException);
      await expect(service.getAvailableSlots(user, 'doc-1', FUTURE_MONDAY)).rejects.toThrow(ForbiddenException);
    });

    it('a user without a hospital is refused', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      await expect(
        service.getAvailability({ id: 'u', role: 'receptionist', hospitalId: null }, 'doc-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('a doctor record without a hospital is refused', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctor, hospitalId: null });
      await expect(
        service.getAvailability({ id: 'u', role: 'hospital_admin', hospitalId: 'hosp-a' }, 'doc-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('super admin can read any hospital', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctor, hospitalId: 'hosp-z' });
      await expect(service.getAvailability({ id: 'sa', role: 'super_admin' }, 'doc-1')).resolves.toBeDefined();
    });
  });

  describe('listAvailabilities scoping', () => {
    const whereOf = () => mockPrisma.doctorAvailability.findMany.mock.calls[0][0].where;

    it('a doctor keeps their own scope and hospital even with ?doctorId= for someone else', async () => {
      const self = { id: 'u', role: 'doctor', hospitalId: 'hosp-a', doctorId: 'doc-1' };
      await service.listAvailabilities(self, { doctorId: 'doc-2' });
      expect(whereOf()).toEqual({
        AND: [
          { hospitalId: 'hosp-a' },
          { doctorId: 'doc-1' },
          { OR: [{ doctorId: 'doc-2' }, { doctorCustomId: { equals: 'doc-2', mode: 'insensitive' } }] },
        ],
      });
    });

    it('a doctor with no linked profile sees nothing', async () => {
      const r = await service.listAvailabilities({ id: 'u', role: 'doctor', hospitalId: 'hosp-a' });
      expect(r.data).toEqual([]);
      expect(mockPrisma.doctorAvailability.findMany).not.toHaveBeenCalled();
    });

    it.each(['patient', 'receptionist', 'hospital_admin'])('%s is restricted to their hospital', async (role) => {
      await service.listAvailabilities({ id: 'u', role, hospitalId: 'hosp-a' }, { doctorId: 'doc-9' });
      expect(whereOf().AND).toContainEqual({ hospitalId: 'hosp-a' });
    });

    it('a user without a hospital sees nothing', async () => {
      const r = await service.listAvailabilities({ id: 'u', role: 'receptionist', hospitalId: null });
      expect(r).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
    });

    it('super admin is unscoped', async () => {
      await service.listAvailabilities({ id: 'sa', role: 'super_admin' });
      expect(whereOf()).toEqual({});
    });
  });

  describe('getAvailableSlots', () => {
    beforeEach(() => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
    });

    it('cancelled and no-show appointments do not block slots', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule);
      await service.getAvailableSlots({ id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' }, 'doc-1', FUTURE_MONDAY);
      expect(mockPrisma.appointment.findMany.mock.calls[0][0].where.status).toEqual({
        notIn: ['Cancelled', 'No_show'],
      });
    });

    it.each([
      [{ startTime: '17:00', endTime: '09:00' }, /must be after startTime/],
      [{ startTime: '9am', endTime: '17:00' }, /startTime '9am' is not a valid time/],
      [{ startTime: '25:00', endTime: '26:00' }, /not a valid time/],
      [{ breakStartTime: '14:00', breakEndTime: '13:00' }, /breakEndTime/],
    ])('reports an invalid stored schedule %j instead of inventing 09:00-17:00', async (patch, msg) => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue({ ...schedule, ...patch });
      const r = await service.getAvailableSlots(
        { id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' },
        'doc-1',
        FUTURE_MONDAY,
      );
      expect(r.slots).toEqual([]);
      expect(r.configured).toBe(true);
      expect(r.message).toMatch(msg);
      expect(mockPrisma.appointment.findMany).not.toHaveBeenCalled();
    });

    it('still reads stored 12-hour times', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue({ ...schedule, startTime: '09:00 AM', endTime: '10:00 AM' });
      const r = await service.getAvailableSlots(
        { id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' },
        'doc-1',
        FUTURE_MONDAY,
      );
      expect(r.slots.map((s: any) => s.startTime)).toEqual(['09:00', '09:30']);
    });

    it('does not mark the whole day booked because of an unreadable appointment time', async () => {
      mockPrisma.doctorAvailability.findFirst.mockResolvedValue(schedule);
      mockPrisma.appointment.findMany.mockResolvedValue([{ id: 'ap', time: 'garbage' }]);
      const r = await service.getAvailableSlots(
        { id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' },
        'doc-1',
        FUTURE_MONDAY,
      );
      expect(r.slots.every((s: any) => !s.isBooked)).toBe(true);
    });

    it('rejects an unknown time zone', async () => {
      await expect(
        service.getAvailableSlots({ id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' }, 'doc-1', FUTURE_MONDAY, 'Mars/Base'),
      ).rejects.toThrow(/Unknown time zone/);
    });

    it('decides past slots in the caller time zone', async () => {
      // 2026-03-10 20:30 UTC is already 2026-03-11 02:00 in Kolkata.
      jest.useFakeTimers({ now: new Date('2026-03-10T20:30:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
      try {
        mockPrisma.doctorAvailability.findFirst.mockResolvedValue({
          ...schedule,
          workingDays: ['Tuesday', 'Wednesday'],
          startTime: '00:00',
          endTime: '23:00',
          slotDurationMinutes: 60,
        });
        const user = { id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' };

        // In Kolkata, 2026-03-10 is already yesterday.
        const past = await service.getAvailableSlots(user, 'doc-1', '2026-03-10', 'Asia/Kolkata');
        expect(past.slots).toEqual([]);
        expect(past.message).toMatch(/past dates/);

        // ...and on 2026-03-11 only the slots before 02:00 local have passed.
        const today = await service.getAvailableSlots(user, 'doc-1', '2026-03-11', 'Asia/Kolkata');
        expect(today.slots.filter((s: any) => s.isPast).map((s: any) => s.startTime)).toEqual(['00:00', '01:00']);

        // In New York it is still 2026-03-10 16:30, so that day is not over.
        const ny = await service.getAvailableSlots(user, 'doc-1', '2026-03-10', 'America/New_York');
        expect(ny.slots.find((s: any) => s.startTime === '17:00')?.isPast).toBe(false);
        expect(ny.slots.find((s: any) => s.startTime === '16:00')?.isPast).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('write-time schedule consistency', () => {
    const admin = { id: 'a', role: 'hospital_admin', hospitalId: 'hosp-a' };

    beforeEach(() => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
    });

    it.each([
      [{ startTime: '17:00', endTime: '09:00' }],
      [{ startTime: '09:00', endTime: '17:00', breakStartTime: '08:00', breakEndTime: '08:30' }],
      [{ startTime: '09:00', endTime: '17:00', breakStartTime: '13:00' }],
      [{ startTime: '09:00', endTime: '09:20', slotDurationMinutes: 30 }],
    ])('setAvailability rejects %j', async (dto) => {
      await expect(service.setAvailability(admin, 'doc-1', dto as any)).rejects.toThrow(BadRequestException);
      expect(mockPrisma.doctorAvailability.upsert).not.toHaveBeenCalled();
    });

    it('updateAvailability checks the change against the stored schedule', async () => {
      mockPrisma.doctorAvailability.findUnique.mockResolvedValue({ ...schedule, startTime: '09:00', endTime: '17:00' });
      await expect(service.updateAvailability(admin, 'doc-1', { endTime: '08:00' } as any)).rejects.toThrow(
        /must be after startTime/,
      );
      await service.updateAvailability(admin, 'doc-1', { endTime: '18:00' } as any);
      expect(mockPrisma.doctorAvailability.upsert).toHaveBeenCalledTimes(1);
    });

    it('an empty break clears it', async () => {
      mockPrisma.doctorAvailability.findUnique.mockResolvedValue({
        ...schedule,
        startTime: '09:00',
        endTime: '17:00',
        breakStartTime: '13:00',
        breakEndTime: '14:00',
      });
      await service.updateAvailability(admin, 'doc-1', { breakStartTime: '', breakEndTime: '' } as any);
      expect(mockPrisma.doctorAvailability.upsert.mock.calls[0][0].update).toMatchObject({
        breakStartTime: '',
        breakEndTime: '',
      });
    });
  });

  describe('helpers', () => {
    it('parseClockMinutes is strict', () => {
      expect(parseClockMinutes('09:30')).toBe(570);
      expect(parseClockMinutes('12:00 AM')).toBe(0);
      expect(parseClockMinutes('12:15 PM')).toBe(735);
      for (const bad of ['', '24:00', '9', '09:60', '13:00 PM', 'abc', null]) {
        expect(parseClockMinutes(bad)).toBeNull();
      }
    });

    it('nowInTimeZone reads the wall clock of the zone', () => {
      const at = new Date('2026-03-10T20:30:00Z');
      expect(nowInTimeZone('Asia/Kolkata', at)).toEqual({ date: '2026-03-11', minutes: 120 });
      expect(nowInTimeZone('UTC', at)).toEqual({ date: '2026-03-10', minutes: 20 * 60 + 30 });
    });
  });
});

describe('Doctor availability DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const {
    CreateDoctorAvailabilityDto,
    UpdateDoctorAvailabilityDto,
    DoctorLeaveDto,
  } = require('../../backend/src/doctor-availability/dto');

  const props = async (cls: any, body: any) =>
    (await validate(plainToInstance(cls, body))).map((e: any) => e.property);

  it.each([CreateDoctorAvailabilityDto, UpdateDoctorAvailabilityDto])('%p accepts a normal schedule', async (cls) => {
    expect(
      await props(cls, {
        workingDays: ['Monday', 'Friday'],
        startTime: '09:00',
        endTime: '17:00',
        breakStartTime: '13:00',
        breakEndTime: '14:00',
        slotDurationMinutes: 30,
        appointmentCapacity: 15,
        leaves: [{ startDate: '2099-01-01', endDate: '2099-01-02', reason: 'Conf', type: 'Leave' }],
      }),
    ).toEqual([]);
  });

  it.each([CreateDoctorAvailabilityDto, UpdateDoctorAvailabilityDto])('%p rejects malformed values', async (cls) => {
    const bad = await props(cls, {
      workingDays: ['Mon', 'Monday', 'Monday'],
      startTime: '9am',
      endTime: '25:00',
      breakStartTime: 'noon',
      slotDurationMinutes: 7.5,
      appointmentCapacity: 0,
    });
    expect(bad).toEqual(
      expect.arrayContaining(['workingDays', 'startTime', 'endTime', 'breakStartTime', 'slotDurationMinutes', 'appointmentCapacity']),
    );
  });

  it('allows an empty break (no break)', async () => {
    expect(await props(UpdateDoctorAvailabilityDto, { breakStartTime: '', breakEndTime: '' })).toEqual([]);
  });

  it('DoctorLeaveDto requires real dates in order', async () => {
    const base = { reason: 'R', type: 'Leave' };
    expect(await props(DoctorLeaveDto, { ...base, startDate: '2099-02-30', endDate: '2099-03-01' })).toContain('startDate');
    expect(await props(DoctorLeaveDto, { ...base, startDate: '2099/01/01', endDate: '2099-01-02' })).toContain('startDate');
    expect(await props(DoctorLeaveDto, { ...base, startDate: '2099-01-05', endDate: '2099-01-04' })).toContain('endDate');
    expect(await props(DoctorLeaveDto, { ...base, startDate: '2099-01-05', endDate: '2099-01-05' })).toEqual([]);
  });
});
