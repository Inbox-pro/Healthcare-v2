import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TenantSafetyValidator } from '../../backend/src/database/tenant-safety.validator';

describe('TenantSafetyValidator (Unit)', () => {
  describe('validateAppointmentTenantConsistency', () => {
    it('should throw BadRequestException if tenantHospitalId is missing', () => {
      expect(() =>
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: '',
        }),
      ).toThrow(BadRequestException);
    });

    it('should pass when patient, doctor, and department match tenant hospital', () => {
      expect(() =>
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'hosp-1',
          patientHospitalId: 'hosp-1',
          doctorHospitalId: 'hosp-1',
          departmentHospitalId: 'hosp-1',
        }),
      ).not.toThrow();
    });

    it('should throw ForbiddenException if patient belongs to different hospital', () => {
      expect(() =>
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'hosp-1',
          patientHospitalId: 'hosp-2',
        }),
      ).toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if doctor belongs to different hospital', () => {
      expect(() =>
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'hosp-1',
          doctorHospitalId: 'hosp-2',
        }),
      ).toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if department belongs to different hospital', () => {
      expect(() =>
        TenantSafetyValidator.validateAppointmentTenantConsistency({
          tenantHospitalId: 'hosp-1',
          departmentHospitalId: 'hosp-2',
        }),
      ).toThrow(ForbiddenException);
    });
  });

  describe('validateDoctorDepartmentConsistency', () => {
    it('should pass when doctor and department share the same hospitalId', () => {
      expect(() =>
        TenantSafetyValidator.validateDoctorDepartmentConsistency({
          doctorHospitalId: 'hosp-1',
          departmentHospitalId: 'hosp-1',
        }),
      ).not.toThrow();
    });

    it('should throw ForbiddenException when doctor and department hospitals differ', () => {
      expect(() =>
        TenantSafetyValidator.validateDoctorDepartmentConsistency({
          doctorHospitalId: 'hosp-1',
          departmentHospitalId: 'hosp-2',
        }),
      ).toThrow(ForbiddenException);
    });
  });
});

