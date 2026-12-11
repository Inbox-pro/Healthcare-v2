import {
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { FINAL_HMS_ROLES, UserRole } from '../../database/constants/hms.constants';
import { IsStrongPassword } from './password-policy.decorator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Name must be at least 2 characters long' })
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  avatar?: string;

  @IsOptional()
  @IsEnum(FINAL_HMS_ROLES, {
    message: `Role must be one of: ${FINAL_HMS_ROLES.join(', ')}`,
  })
  role?: UserRole;

  @IsOptional()
  @IsStrongPassword()
  password?: string;
}
