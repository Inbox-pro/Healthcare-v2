import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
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

export class EmergencyContactDto {
  @IsString()
  @IsNotEmpty({ message: 'Emergency contact name is required' })
  name!: string;

  @IsOptional()
  @IsString()
  relationship?: string;

  @IsOptional()
  @IsString()
  relation?: string;

  @IsString()
  @IsNotEmpty({ message: 'Emergency contact phone is required' })
  phone!: string;
}

export class PatientInsuranceDto {
  @IsOptional()
  @IsString()
  provider?: string;

  @IsOptional()
  @IsString()
  policyNumber?: string;

  @IsOptional()
  @IsString()
  validUntil?: string;

  @IsOptional()
  @IsString()
  validTill?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  coverageAmount?: number;
}

export class CreatePatientDto {
  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString({ message: 'hospitalId must be a valid string identifier' })
  hospitalId?: string;

  @IsOptional()
  @IsString({ message: 'userId must be a valid string identifier' })
  userId?: string;

  @IsString()
  @IsNotEmpty({ message: 'First name is required' })
  firstName!: string;

  @IsOptional()
  @IsString()
  middleName?: string;

  @IsString()
  @IsNotEmpty({ message: 'Last name is required' })
  lastName!: string;

  @IsOptional()
  @IsEmail({}, { message: 'Valid email address required' })
  email?: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone!: string;

  @IsString()
  @IsNotEmpty({ message: 'Date of birth is required (YYYY-MM-DD)' })
  dateOfBirth!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  age?: number;

  @IsEnum(GENDERS, {
    message: `gender must be one of: ${GENDERS.join(', ')}`,
  })
  gender!: Gender;

  @IsEnum(BLOOD_GROUPS, {
    message: `bloodGroup must be one of: ${BLOOD_GROUPS.join(', ')}`,
  })
  bloodGroup!: BloodGroup;

  @IsString()
  @IsNotEmpty({ message: 'Address is required' })
  address!: string;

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

  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyContactDto)
  emergencyContact!: EmergencyContactDto;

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

  @IsOptional()
  @IsBoolean()
  createPortalAccount?: boolean;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  portalPassword?: string;
}
