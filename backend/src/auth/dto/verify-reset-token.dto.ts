import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyResetTokenDto {
  @IsNotEmpty({ message: 'Reset token is required' })
  @IsString({ message: 'Reset token must be a string' })
  token!: string;
}

