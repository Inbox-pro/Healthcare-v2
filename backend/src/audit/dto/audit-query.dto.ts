import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const DATE_MESSAGE = (field: string) => `${field} must be a date (YYYY-MM-DD) or an ISO 8601 date-time`;

export class AuditQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  module?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  userRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  /** Inclusive. A date-only value starts at 00:00:00 UTC. */
  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE('startDate') })
  startDate?: string;

  /** Inclusive. A date-only value covers the whole day (until 23:59:59.999 UTC). */
  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE('endDate') })
  endDate?: string;

  /** Page size, 1-500 (default 100). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be a whole number' })
  @Min(1)
  @Max(500)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'skip must be a whole number' })
  @Min(0)
  skip?: number;
}
