import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
  AppointmentStatus,
  AppointmentType,
} from '../../database/constants/hms.constants';

export class AppointmentQueryDto {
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
  @IsEnum(APPOINTMENT_STATUSES, {
    message: `status must be one of: ${APPOINTMENT_STATUSES.join(', ')}`,
  })
  status?: AppointmentStatus;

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
  doctorId?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsEnum(APPOINTMENT_TYPES, {
    message: `appointmentType must be one of: ${APPOINTMENT_TYPES.join(', ')}`,
  })
  appointmentType?: AppointmentType;

  @IsOptional()
  @IsString()
  search?: string;
}
