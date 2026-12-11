import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { USER_STATUSES, UserStatus } from '../../database/constants/hms.constants';

export class UpdateUserStatusDto {
  @IsNotEmpty({ message: 'Status is required' })
  @IsEnum(USER_STATUSES, {
    message: `Status must be one of: ${USER_STATUSES.join(', ')}`,
  })
  status!: UserStatus;

  @IsOptional()
  @IsString()
  reason?: string;
}
