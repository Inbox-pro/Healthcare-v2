import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  STAFF_RECORD_ROLES,
  STAFF_SHIFTS,
  STAFF_STATUSES,
  StaffRecordRole,
  StaffShift,
  StaffStatus,
} from '../../database/constants/hms.constants';

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(STAFF_RECORD_ROLES, {
    message: `Role must be one of the staff roles: ${STAFF_RECORD_ROLES.join(', ')}`,
  })
  role?: StaffRecordRole;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString({ message: 'departmentId must be a valid identifier string' })
  departmentId?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Valid email required' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEnum(STAFF_SHIFTS, {
    message: `shift must be one of: ${STAFF_SHIFTS.join(', ')}`,
  })
  shift?: StaffShift;

  @IsOptional()
  @IsEnum(STAFF_STATUSES, {
    message: `status must be one of: ${STAFF_STATUSES.join(', ')}`,
  })
  status?: StaffStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salary?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
