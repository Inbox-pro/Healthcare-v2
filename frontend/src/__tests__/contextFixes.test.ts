import { describe, expect, it } from 'vitest';
import { toPatientVital } from '../context/HMSContext';
import { getRolePermissions, NO_PERMISSIONS, ROLE_PERMISSIONS } from '../context/AuthContext';

describe('toPatientVital', () => {
  it('maps server formatVital fields to PatientVital', () => {
    const mapped = toPatientVital(
      {
        id: 'vit-1',
        patientId: 'pat-1',
        recordedAt: '2026-12-10T07:15:30.000Z',
        bloodPressure: '125/82',
        pulse: 76,
        temperature: 98.6,
        oxygenSaturation: 99,
        respiratoryRate: 16,
        painScore: 2,
        notes: 'Resting comfortably',
        recordedBy: 'usr-1',
        recordedByName: 'Nurse Priya',
      },
      'John Doe',
    );

    expect(mapped).toEqual({
      id: 'vit-1',
      patientId: 'pat-1',
      patientName: 'John Doe',
      recordedAt: '2026-12-10 07:15:30',
      systolicBP: 125,
      diastolicBP: 82,
      heartRate: 76,
      temperature: 98.6,
      spo2: 99,
      respiratoryRate: 16,
      painScore: 2,
      nurseNotes: 'Resting comfortably',
      recordedBy: 'usr-1',
      nurseName: 'Nurse Priya',
    });
  });

  it('prefers explicit numeric fields and tolerates missing values', () => {
    const mapped = toPatientVital(
      {
        _id: 'vit-2',
        patientId: 'pat-2',
        patientName: 'Jane Smith',
        bloodPressureSystolic: 118,
        bloodPressureDiastolic: 74,
        heartRate: 68,
        spo2: 97,
      },
      'Fallback Name',
      'Nurse Alex',
    );

    expect(mapped.id).toBe('vit-2');
    expect(mapped.patientName).toBe('Jane Smith');
    expect(mapped.systolicBP).toBe(118);
    expect(mapped.diastolicBP).toBe(74);
    expect(mapped.heartRate).toBe(68);
    expect(mapped.spo2).toBe(97);
    expect(mapped.temperature).toBe(0);
    expect(mapped.respiratoryRate).toBe(0);
    expect(mapped.painScore).toBeUndefined();
    expect(mapped.nurseNotes).toBe('');
    expect(mapped.nurseName).toBe('Nurse Alex');
    expect(mapped.recordedAt).toBe('');
  });
});

describe('getRolePermissions unknown-role fallback', () => {
  it('returns NO_PERMISSIONS for unknown, nullish, or prototype-key roles', () => {
    for (const badRole of ['unknown_role', '', null, undefined, 'toString', 'constructor']) {
      const perms = getRolePermissions(badRole);
      expect(perms).toBe(NO_PERMISSIONS);
      expect(perms.allowedModules).toEqual([]);
      expect(perms.canViewDashboard).toBe(false);
      expect(perms.canManageUsers).toBe(false);
      expect(perms.canEditSettings).toBe(false);
    }
  });

  it('returns configured permissions for known roles', () => {
    expect(getRolePermissions('doctor')).toBe(ROLE_PERMISSIONS.doctor);
    expect(getRolePermissions('super_admin')).toBe(ROLE_PERMISSIONS.super_admin);
  });
});
