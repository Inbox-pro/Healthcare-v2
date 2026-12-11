import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  PRESCRIPTION_STATUSES,
  PrescriptionStatus,
} from '../../database/constants/hms.constants';
import { PrescriptionMedicineItemDto } from './create-prescription.dto';

export class UpdatePrescriptionDto {
  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  doctorId?: string;

  @IsOptional()
  @IsString()
  consultationId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  diagnosis?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Prescription must contain at least one medicine item if medicines updated' })
  @ValidateNested({ each: true })
  @Type(() => PrescriptionMedicineItemDto)
  medicines?: PrescriptionMedicineItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(PRESCRIPTION_STATUSES, {
    message: `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
  })
  status?: PrescriptionStatus;
}
