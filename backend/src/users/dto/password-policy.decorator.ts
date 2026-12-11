import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/**
 * Administrative password policy shared by CreateUserDto and UpdateUserDto, so an admin
 * cannot set a weaker password on update than the one required at account creation.
 */
export function IsStrongPassword(): PropertyDecorator {
  return applyDecorators(
    IsString(),
    MinLength(12, { message: 'Password must be at least 12 characters long' }),
    MaxLength(128, { message: 'Password must not exceed 128 characters' }),
    Matches(/^[^\s].*[^\s]$|^[^\s]$/, {
      message: 'Password must not contain leading or trailing whitespace',
    }),
    Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).*$/, {
      message:
        'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    }),
  );
}
