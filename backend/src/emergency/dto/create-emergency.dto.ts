import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { EMERGENCY_SETTABLE_STATUSES } from '../../database/constants/hms.constants';

export const TRIAGE_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;

/**
 * Emergency vital signs. Ranges are physiological bounds that reject typos and junk, not
 * clinical thresholds. Temperature accepts °C (25-45) or °F (77-113): the UI records °F.
 */
export class EmergencyVitalsDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{2,3}\/\d{2,3}$/, { message: 'bp must look like 120/80' })
  bp?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  pulse?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  spo2?: number;

  @IsOptional()
  @IsNumber()
  @Min(25)
  @Max(113)
  temp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  hr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  rr?: number;
}

export class CreateEmergencyDto {
  @IsNotEmpty({ message: 'Patient name is required' })
  @IsString()
  @MaxLength(200)
  patientName!: string;

  /** A registered patient (id or patient code); must exist in the caller's hospital. */
  @IsOptional()
  @IsString()
  patientId?: string;

  @IsInt()
  @Min(0, { message: 'Age must be non-negative' })
  @Max(150, { message: 'Age cannot exceed 150' })
  age!: number;

  @IsOptional()
  @IsEnum(['Male', 'Female', 'Other'], {
    message: 'gender must be Male, Female, or Other',
  })
  gender?: 'Male' | 'Female' | 'Other';

  @IsOptional()
  @IsIn(TRIAGE_PRIORITIES as unknown as string[], {
    message: 'triagePriority must be Critical, High, Medium, or Low',
  })
  triagePriority?: string;

  @IsNotEmpty({ message: 'Chief complaint is required' })
  @IsString()
  @MaxLength(1000)
  chiefComplaint!: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyVitalsDto)
  vitals?: EmergencyVitalsDto;

  /** A doctor (id or doctor code); must exist, be active and be in the caller's hospital. */
  @IsOptional()
  @IsString()
  assignedDoctorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  assignedDoctorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  arrivalMode?: string;

  @IsOptional()
  @IsIn(EMERGENCY_SETTABLE_STATUSES as unknown as string[], {
    message: `status must be one of: ${EMERGENCY_SETTABLE_STATUSES.join(', ')}`,
  })
  status?: string;
}
