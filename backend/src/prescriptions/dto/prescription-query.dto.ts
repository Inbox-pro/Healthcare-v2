import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  PRESCRIPTION_STATUSES,
  PrescriptionStatus,
} from '../../database/constants/hms.constants';

export class PrescriptionQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsEnum(PRESCRIPTION_STATUSES, {
    message: `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
  })
  status?: PrescriptionStatus;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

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
  @Type(() => Boolean)
  @IsBoolean()
  dispensed?: boolean;

  @IsOptional()
  @IsString()
  search?: string;
}
