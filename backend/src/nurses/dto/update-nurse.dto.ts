import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  STAFF_SHIFTS,
  StaffShift,
  WARD_TYPES,
  WardType,
} from '../../database/constants/hms.constants';

export class UpdateNurseDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  qualification?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString({ message: 'departmentId must be a valid identifier string' })
  departmentId?: string;

  @IsOptional()
  @IsEnum(WARD_TYPES, {
    message: `assignedWard must be one of: ${WARD_TYPES.join(', ')}`,
  })
  assignedWard?: WardType;

  @IsOptional()
  @IsEnum(STAFF_SHIFTS, {
    message: `shift must be one of: ${STAFF_SHIFTS.join(', ')}`,
  })
  shift?: StaffShift;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Valid institutional email is required' })
  email?: string;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
