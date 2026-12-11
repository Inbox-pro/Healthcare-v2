import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  PRESCRIPTION_STATUSES,
  PrescriptionStatus,
} from '../../database/constants/hms.constants';

export class PrescriptionMedicineItemDto {
  @IsOptional()
  @IsString({ message: 'medicineId must be a valid string identifier' })
  medicineId?: string;

  @IsString()
  @IsNotEmpty({ message: 'medicineName is required' })
  medicineName!: string;

  @IsString()
  @IsNotEmpty({ message: 'dosage is required' })
  dosage!: string;

  @IsString()
  @IsNotEmpty({ message: 'frequency is required' })
  frequency!: string;

  @IsString()
  @IsNotEmpty({ message: 'duration is required' })
  duration!: string;

  @IsOptional()
  @IsString()
  route?: string = 'Oral';

  @IsOptional()
  @IsString()
  instructions?: string = 'After meals';

  @IsOptional()
  @IsNumber()
  @Min(1, { message: 'quantity must be at least 1' })
  quantity?: number = 1;
}

export class CreatePrescriptionDto {
  @IsString()
  @IsNotEmpty({ message: 'patientId is required' })
  patientId!: string;

  @IsOptional()
  @IsString({ message: 'doctorId must be a valid string identifier' })
  doctorId?: string;

  @IsOptional()
  @IsString()
  consultationId?: string;

  @IsOptional()
  @IsString()
  appointmentId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Prescription date is required (YYYY-MM-DD)' })
  date!: string;

  @IsString()
  @IsNotEmpty({ message: 'Diagnosis is required' })
  diagnosis!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Prescription must contain at least one medicine item' })
  @ValidateNested({ each: true })
  @Type(() => PrescriptionMedicineItemDto)
  medicines!: PrescriptionMedicineItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(PRESCRIPTION_STATUSES, {
    message: `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
  })
  status?: PrescriptionStatus;
}
