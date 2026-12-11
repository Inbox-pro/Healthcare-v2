import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OperationTheatreService } from '../../backend/src/operation-theatre/operation-theatre.service';
import { CreateOtDto, UpdateOtDto, UpdateOtStatusDto } from '../../backend/src/operation-theatre/dto';
import { resolveOtSlot, parseOtClock } from '../../backend/src/operation-theatre/ot-schedule';
import { createMockPrismaService } from '../test-mocks';

describe('OperationTheatreService', () => {
  let service: OperationTheatreService;
  let prisma: any;

  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-a', name: 'Admin A' };
  const patientA = { id: 'pat-1', customId: 'PAT-1', hospitalId: 'hosp-a', firstName: 'Jo', lastName: 'Doe', isActive: true };
  const record = {
    id: 'ot-1', customId: 'OT-1', hospitalId: 'hosp-a', patientId: 'pat-1', theatreNumber: 'OT-1 (Main Surgical Suite)',
    procedureName: 'Appendectomy', scheduledDate: '2026-12-10', startTime: '08:00 AM', endTime: '11:30 AM',
    durationMinutes: 210, status: 'Scheduled', surgicalNotes: 'Pre-op: NPO from midnight',
    preOpChecklistComplete: false, pacClearance: true, patient: patientA,
  };
  const baseDto: any = {
    theatreNumber: 'OT-1 (Main Surgical Suite)', procedureName: 'Hernia repair', patientId: 'pat-1',
    scheduledDate: '2026-12-10',
  };

  beforeEach(() => {
    prisma = createMockPrismaService();
    service = new OperationTheatreService(prisma);
    jest.spyOn(service as any, 'createAuditLog').mockResolvedValue(undefined);
  });

  describe('createOT tenant checks', () => {
    it('refuses a patient from another hospital', async () => {
      prisma.patient.findFirst.mockResolvedValue({ ...patientA, hospitalId: 'hosp-b' });
      await expect(service.createOT(admin, { ...baseDto, startTime: '01:00 PM' })).rejects.toThrow(ForbiddenException);
      expect(prisma.oTRecord.create).not.toHaveBeenCalled();
    });

    it('a non-super-admin cannot book in another hospital via hospitalId', async () => {
      await expect(service.createOT(admin, { ...baseDto, hospitalId: 'hosp-b' })).rejects.toThrow(/another hospital/);
    });

    it('staff without a hospital cannot book; super admin books in the patient hospital', async () => {
      await expect(service.createOT({ id: 'x', role: 'doctor' }, baseDto)).rejects.toThrow(ForbiddenException);
      prisma.patient.findFirst.mockResolvedValue(patientA);
      await service.createOT({ id: 'sa', role: 'super_admin' }, { ...baseDto, startTime: '01:00 PM' });
      expect(prisma.oTRecord.create.mock.calls[0][0].data.hospitalId).toBe('hosp-a');
    });

    it('unknown patient is 404', async () => {
      await expect(service.createOT(admin, baseDto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('theatre double-booking', () => {
    beforeEach(() => {
      prisma.patient.findFirst.mockResolvedValue(patientA);
      prisma.oTRecord.findMany.mockResolvedValue([record]);
    });

    it('refuses an overlapping slot in the same theatre (name compared loosely)', async () => {
      await expect(
        service.createOT(admin, { ...baseDto, theatreNumber: '  ot-1 (main surgical suite) ', startTime: '10:00 AM' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.oTRecord.create).not.toHaveBeenCalled();
      // The check is serialised per theatre/day with a transaction-scoped lock.
      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.oTRecord.findMany.mock.calls[0][0].where).toMatchObject({
        hospitalId: 'hosp-a', scheduledDate: '2026-12-10', status: { notIn: ['Cancelled'] },
      });
    });

    it('accepts back-to-back bookings and other theatres', async () => {
      await service.createOT(admin, { ...baseDto, startTime: '11:30 AM', endTime: '01:00 PM' });
      await service.createOT(admin, { ...baseDto, theatreNumber: 'OT-2', startTime: '09:00 AM' });
      expect(prisma.oTRecord.create).toHaveBeenCalledTimes(2);
    });

    it('understands the range the booking form sends as startTime', async () => {
      prisma.oTRecord.findMany.mockResolvedValue([]);
      await service.createOT(admin, { ...baseDto, startTime: '08:00 AM - 11:30 AM' });
      expect(prisma.oTRecord.create.mock.calls[0][0].data).toMatchObject({
        startTime: '08:00 AM', endTime: '11:30 AM', durationMinutes: 210,
      });
    });

    it('rescheduling into a busy slot is refused, excluding the record itself', async () => {
      prisma.oTRecord.findFirst.mockResolvedValue({ ...record, id: 'ot-2', startTime: '01:00 PM', endTime: '02:00 PM', durationMinutes: 60 });
      await expect(service.updateOT(admin, 'ot-2', { startTime: '09:00 AM' } as any)).rejects.toThrow(ConflictException);
      expect(prisma.oTRecord.findMany.mock.calls[0][0].where.id).toEqual({ not: 'ot-2' });
    });

    it('moving the start keeps the planned length', async () => {
      prisma.oTRecord.findMany.mockResolvedValue([]);
      prisma.oTRecord.findFirst.mockResolvedValue(record);
      await service.updateOT(admin, 'ot-1', { startTime: '01:00 PM' } as any);
      expect(prisma.oTRecord.update.mock.calls[0][0].data).toMatchObject({
        startTime: '01:00 PM', endTime: '04:30 PM', durationMinutes: 210,
      });
    });

    it('re-booking a cancelled surgery checks the theatre again', async () => {
      prisma.oTRecord.findFirst.mockResolvedValue({ ...record, id: 'ot-9', status: 'Cancelled' });
      await expect(service.updateStatus(admin, 'ot-9', 'Scheduled')).rejects.toThrow(ConflictException);
    });

    it('end before start is refused', async () => {
      await expect(service.createOT(admin, { ...baseDto, startTime: '02:00 PM', endTime: '01:00 PM' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('checklist flags', () => {
    it('are read from the stored columns', async () => {
      prisma.oTRecord.findFirst.mockResolvedValue({ ...record, preOpChecklistComplete: true, pacClearance: true });
      const r = await service.getOTById(admin, 'ot-1');
      expect(r.preOpChecklistComplete).toBe(true);
      expect(r.pacClearance).toBe(true);
    });

    it('updateChecklist writes the columns, not the notes', async () => {
      prisma.oTRecord.findFirst.mockResolvedValue(record);
      prisma.oTRecord.update.mockImplementation(({ data }: any) => Promise.resolve({ ...record, ...data }));
      const r = await service.updateChecklist(admin, 'ot-1', { preOpChecklistComplete: true });
      expect(prisma.oTRecord.update.mock.calls[0][0].data).toEqual({ preOpChecklistComplete: true });
      expect(r.preOpChecklistComplete).toBe(true);
      expect(r.pacClearance).toBe(true);
    });

    it('are persisted on create', async () => {
      prisma.patient.findFirst.mockResolvedValue(patientA);
      await service.createOT(admin, { ...baseDto, pacClearance: true, preOpChecklistComplete: true });
      expect(prisma.oTRecord.create.mock.calls[0][0].data).toMatchObject({ pacClearance: true, preOpChecklistComplete: true });
    });
  });

  describe('updateStatus', () => {
    beforeEach(() => {
      prisma.oTRecord.findFirst.mockResolvedValue(record);
    });

    it('appends notes instead of overwriting them', async () => {
      await service.updateStatus(admin, 'ot-1', 'In Progress', 'Incision made');
      const { where, data } = prisma.oTRecord.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'ot-1', status: 'Scheduled' });
      expect(data.status).toBe('In Progress');
      expect(data.surgicalNotes).toMatch(/^Pre-op: NPO from midnight\n\[In Progress - Admin A, .+\] Incision made$/);
    });

    it('leaves notes alone when none are sent', async () => {
      await service.updateStatus(admin, 'ot-1', 'In Preparation');
      expect(prisma.oTRecord.updateMany.mock.calls[0][0].data).toEqual({ status: 'In Preparation' });
    });

    it('rejects unknown statuses and invalid transitions', async () => {
      await expect(service.updateStatus(admin, 'ot-1', 'In_Progress')).rejects.toThrow(BadRequestException);
      prisma.oTRecord.findFirst.mockResolvedValue({ ...record, status: 'Completed' });
      await expect(service.updateStatus(admin, 'ot-1', 'Scheduled')).rejects.toThrow(/can no longer change/);
    });

    it('a concurrent change is a conflict', async () => {
      prisma.oTRecord.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.updateStatus(admin, 'ot-1', 'In Progress')).rejects.toThrow(ConflictException);
    });

    it('cross-hospital and hospital-less users are refused', async () => {
      await expect(service.updateStatus({ ...admin, hospitalId: 'hosp-b' }, 'ot-1', 'Cancelled')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.updateStatus({ ...admin, hospitalId: null }, 'ot-1', 'Cancelled')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  it('listOT returns nothing to staff without a hospital', async () => {
    const r = await service.listOT({ id: 'x', role: 'doctor' });
    expect(r).toEqual({ otSchedule: [], total: 0 });
    expect(prisma.oTRecord.findMany).not.toHaveBeenCalled();
  });
});

describe('OT time handling and DTOs', () => {
  it('parses 12-hour, 24-hour and ranges', () => {
    expect(parseOtClock('08:30 AM')).toBe(510);
    expect(parseOtClock('12:00 AM')).toBe(0);
    expect(parseOtClock('12:15 PM')).toBe(735);
    expect(parseOtClock('14:05')).toBe(845);
    expect(parseOtClock('25:00')).toBeNull();
    expect(resolveOtSlot({ startTime: '09:00' })).toMatchObject({ startTime: '09:00 AM', endTime: '11:00 AM' });
    expect(resolveOtSlot({ startTime: '11:00 PM', durationMinutes: 120 })).toMatch(/midnight/);
  });

  const errs = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e) => e.property);

  it('status DTO only accepts known statuses', async () => {
    expect(await errs(UpdateOtStatusDto, { status: 'In Progress', surgicalNotes: 'x' })).toEqual([]);
    expect(await errs(UpdateOtStatusDto, { status: 'In_Progress' })).toContain('status');
    expect(await errs(UpdateOtDto, { status: 'Done' })).toContain('status');
  });

  it('create DTO validates date, times and status', async () => {
    const base = { theatreNumber: 'OT-1', procedureName: 'x', patientId: 'p' };
    expect(await errs(CreateOtDto, { ...base, scheduledDate: '2026-12-10', startTime: '08:00 AM - 11:30 AM' })).toEqual([]);
    expect(await errs(CreateOtDto, { ...base, scheduledDate: '2026-02-30' })).toContain('scheduledDate');
    expect(await errs(CreateOtDto, { ...base, startTime: 'morning' })).toContain('startTime');
    expect(await errs(CreateOtDto, { ...base, status: 'Completed' })).toContain('status');
  });
});
