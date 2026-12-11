import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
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

export class CreateStaffDto {
  @IsString()
  @IsNotEmpty({ message: 'Staff custom ID is required (e.g. STF-301)' })
  customId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Staff name is required' })
  name!: string;

  @IsEnum(STAFF_RECORD_ROLES, {
    message: `Role must be one of the staff roles: ${STAFF_RECORD_ROLES.join(', ')}`,
  })
  role!: StaffRecordRole;

  @IsString()
  @IsNotEmpty({ message: 'Designation is required' })
  designation!: string;

  @IsString()
  @IsNotEmpty({ message: 'Department is required' })
  department!: string;

  @IsOptional()
  @IsString({ message: 'departmentId must be a valid identifier string' })
  departmentId?: string;

  @IsOptional()
  @IsString({ message: 'hospitalId must be a valid identifier string' })
  hospitalId?: string;

  @IsOptional()
  @IsString({ message: 'userId must be a valid identifier string' })
  userId?: string;

  @IsEmail({}, { message: 'Valid institutional email is required' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone!: string;

  @IsString()
  @IsNotEmpty({ message: 'Joined date is required (e.g. 2026-01-15)' })
  joinedDate!: string;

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
}
