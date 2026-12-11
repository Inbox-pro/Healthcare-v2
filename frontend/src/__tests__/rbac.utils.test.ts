import { describe, expect, it } from 'vitest';
import { canPerform, getDayName, calculateDoctorSlots, ROLE_CONFIGS } from '../utils/rbac';

describe('canPerform with a module', () => {
  it('does not let role-wide actions grant CREATE/EDIT on a view-only module', () => {
    // doctor: actions VIEW/CREATE/EDIT, but only pharmacy:view and lab:view
    expect(canPerform('doctor', 'view', 'pharmacy')).toBe(true);
    expect(canPerform('doctor', 'create', 'pharmacy')).toBe(false);
    expect(canPerform('doctor', 'edit', 'lab')).toBe(false);
    expect(canPerform('nurse', 'create', 'prescriptions')).toBe(false);
    expect(canPerform('doctor', 'pharmacy:create')).toBe(false);
  });

  it('still grants what the module permissions list', () => {
    expect(canPerform('doctor', 'create', 'prescriptions')).toBe(true);
    expect(canPerform('nurse', 'edit', 'ipd')).toBe(true);
    expect(canPerform('pharmacist', 'dispense', 'pharmacy')).toBe(true);
  });

  it('maps alternate module spellings onto their permissions', () => {
    expect(canPerform('doctor', 'view', 'laboratory')).toBe(true);
    expect(canPerform('doctor', 'create', 'laboratory')).toBe(false);
    expect(canPerform('receptionist', 'view', 'doctor-availability')).toBe(true);
    expect(canPerform('receptionist', 'edit', 'doctor-availability')).toBe(false);
  });

  it('treats an allowed module with no permission entries as view-only', () => {
    expect(canPerform('doctor', 'view', 'dashboard')).toBe(true);
    expect(canPerform('doctor', 'create', 'dashboard')).toBe(false);
  });

  it('still refuses modules outside allowedModules, even with a stray permission', () => {
    // receptionist has ipd:* permissions but ipd is not an allowed module
    expect(canPerform('receptionist', 'view', 'ipd')).toBe(false);
  });

  it('answers role-wide questions (no module) from actions, and admins are unchanged', () => {
    expect(canPerform('doctor', 'create')).toBe(true);
    expect(canPerform('insurance_staff', 'create')).toBe(false);
    expect(canPerform('hospital_admin', 'delete', 'billing')).toBe(true);
  });

  it('every role can still view every module it is allowed to open', () => {
    for (const [role, config] of Object.entries(ROLE_CONFIGS)) {
      for (const mod of config.allowedModules) {
        if (role === 'super_admin' || role === 'hospital_admin') continue;
        if (mod === 'patients') continue; // decided by the patient record helpers
        expect(canPerform(role, 'view', mod), `${role} view ${mod}`).toBe(true);
      }
    }
  });
});

describe('getDayName', () => {
  it('returns the weekday for a valid date', () => {
    expect(getDayName('2026-12-10')).toBe('Thursday');
  });

  it("returns 'Monday' for invalid or impossible dates instead of undefined", () => {
    for (const bad of ['', 'not-a-date', '2026-02-31', '2026-13-01', undefined as any]) {
      expect(getDayName(bad), String(bad)).toBe('Monday');
    }
  });
});

describe('calculateDoctorSlots slot duration', () => {
  const doctor: any = { id: 'd1', name: 'Dr. Test', isAvailable: true, scheduleDays: ['Thursday'] };
  const schedule = (slotDurationMinutes: any): any => ({
    workingDays: ['Thursday'],
    startTime: '09:00',
    endTime: '11:00',
    breakStartTime: '13:00',
    breakEndTime: '14:00',
    slotDurationMinutes,
    leaves: [],
  });

  it('uses a valid duration', () => {
    expect(calculateDoctorSlots(doctor, schedule(60), '2026-12-10', []).allSlots).toEqual(['9:00 AM', '10:00 AM']);
  });

  it('terminates and falls back to 30 minutes for negative, fractional or non-numeric durations', () => {
    for (const bad of [-15, 0.5, Number.NaN, 'abc']) {
      expect(calculateDoctorSlots(doctor, schedule(bad), '2026-12-10', []).allSlots, String(bad)).toHaveLength(4);
    }
  });
});

describe('canPerform patient edit', () => {
  it('allows a patient with a patientId to edit patients and denies one without', () => {
    expect(canPerform({ id: 'u1', role: 'patient', patientId: 'pat-1' } as any, 'edit', 'patients')).toBe(true);
    expect(canPerform({ id: 'u2', role: 'patient' } as any, 'edit', 'patients')).toBe(false);
  });
});
