import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  BLOOD_GROUPS,
  BloodGroup,
  GENDERS,
  Gender,
  PATIENT_STATUSES,
  PatientStatus,
} from '../../database/constants/hms.constants';
import { EmergencyContactDto, PatientInsuranceDto } from './create-patient.dto';

export class UpdatePatientDto {
  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  middleName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Valid email address required' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  age?: number;

  @IsOptional()
  @IsEnum(GENDERS, {
    message: `gender must be one of: ${GENDERS.join(', ')}`,
  })
  gender?: Gender;

  @IsOptional()
  @IsEnum(BLOOD_GROUPS, {
    message: `bloodGroup must be one of: ${BLOOD_GROUPS.join(', ')}`,
  })
  bloodGroup?: BloodGroup;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyContactDto)
  emergencyContact?: EmergencyContactDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allergies?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  chronicConditions?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PatientInsuranceDto)
  insurance?: PatientInsuranceDto;

  @IsOptional()
  @IsString()
  insuranceProvider?: string;

  @IsOptional()
  @IsString()
  insurancePolicyNumber?: string;

  @IsOptional()
  @IsString({ message: 'departmentId must be a valid string identifier' })
  departmentId?: string;

  @IsOptional()
  @IsString({ message: 'assignedDoctorId must be a valid string identifier' })
  assignedDoctorId?: string;

  @IsOptional()
  @IsString()
  assignedDoctorName?: string;

  @IsOptional()
  @IsEnum(PATIENT_STATUSES, {
    message: `status must be one of: ${PATIENT_STATUSES.join(', ')}`,
  })
  status?: PatientStatus;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
