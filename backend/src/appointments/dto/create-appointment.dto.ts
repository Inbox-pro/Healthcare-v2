import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  APPOINTMENT_TYPES,
  AppointmentType,
} from '../../database/constants/hms.constants';

export class CreateAppointmentDto {
  @IsString()
  @IsNotEmpty({ message: 'patientId is required' })
  patientId!: string;

  @IsOptional()
  @IsString()
  patientCustomId?: string;

  @IsOptional()
  @IsString()
  patientCode?: string;

  @IsString()
  @IsNotEmpty({ message: 'doctorId is required' })
  doctorId!: string;

  @IsOptional()
  @IsString()
  doctorCustomId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  departmentName?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Appointment date is required (YYYY-MM-DD)' })
  date!: string;

  @IsString()
  @IsNotEmpty({ message: 'Appointment time is required (e.g. 10:00 or 10:00 - 10:30)' })
  time!: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsEnum(APPOINTMENT_TYPES, {
    message: `type must be one of: ${APPOINTMENT_TYPES.join(', ')}`,
  })
  type?: AppointmentType;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  consultationFee?: number;
}
