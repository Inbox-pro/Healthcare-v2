import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Body for PATCH /doctors/:id/block. A real class so the global ValidationPipe checks it:
 * with @Body('isBlocked') the pipe saw a plain Boolean metatype and validated nothing, so
 * values like "false" (a truthy string) or a missing field reached the database update.
 */
export class BlockDoctorDto {
  @IsBoolean({ message: 'isBlocked must be a boolean' })
  isBlocked!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'blockReason must not exceed 500 characters' })
  blockReason?: string;
}
