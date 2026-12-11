import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  STAFF_SHIFTS,
  StaffShift,
  WARD_TYPES,
  WardType,
} from '../../database/constants/hms.constants';

export class CreateNurseDto {
  @IsString()
  @IsNotEmpty({ message: 'Nurse custom ID is required (e.g. NUR-101)' })
  customId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Nurse name is required' })
  name!: string;

  @IsOptional()
  @IsString()
  qualification?: string;

  @IsString()
  @IsNotEmpty({ message: 'Department is required' })
  department!: string;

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

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone!: string;

  @IsEmail({}, { message: 'Valid institutional email is required' })
  email!: string;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsString({ message: 'hospitalId must be a valid identifier string' })
  hospitalId?: string;

  @IsOptional()
  @IsString({ message: 'userId must be a valid identifier string' })
  userId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
