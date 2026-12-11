import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { IsStrongPassword } from './password-policy.decorator';
import {
  FINAL_HMS_ROLES,
  USER_STATUSES,
  UserRole,
  UserStatus,
} from '../../database/constants/hms.constants';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'User name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters long' })
  @MaxLength(100, { message: 'Name must not exceed 100 characters' })
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Please provide a valid institutional email address' })
  @MaxLength(255, { message: 'Email must not exceed 255 characters' })
  email!: string;

  @IsStrongPassword()
  password!: string;

  @IsEnum(FINAL_HMS_ROLES, {
    message: `Role must be one of: ${FINAL_HMS_ROLES.join(', ')}`,
  })
  role!: UserRole;

  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString({ message: 'hospitalId must be a valid ID string' })
  hospitalId?: string;

  @IsOptional()
  @IsString({ message: 'doctorId must be a valid ID string' })
  doctorId?: string;

  @IsOptional()
  @IsString()
  doctorCode?: string;

  @IsOptional()
  @IsString({ message: 'patientId must be a valid ID string' })
  patientId?: string;

  @IsOptional()
  @IsString()
  patientCode?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  avatar?: string;

  @IsOptional()
  @IsEnum(USER_STATUSES, {
    message: `Status must be one of: ${USER_STATUSES.join(', ')}`,
  })
  status?: UserStatus;
}
