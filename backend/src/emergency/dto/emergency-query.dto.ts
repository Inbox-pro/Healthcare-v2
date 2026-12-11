import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { EMERGENCY_STATUSES } from '../../database/constants/hms.constants';
import { TRIAGE_PRIORITIES } from './create-emergency.dto';

export class EmergencyQueryDto {
  @IsOptional()
  @IsIn(EMERGENCY_STATUSES as unknown as string[], {
    message: `status must be one of: ${EMERGENCY_STATUSES.join(', ')}`,
  })
  status?: string;

  @IsOptional()
  @IsIn(TRIAGE_PRIORITIES as unknown as string[], {
    message: 'triagePriority must be Critical, High, Medium, or Low',
  })
  triagePriority?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  /** Page size, 1-100 (default 50). Non-numeric values are rejected instead of crashing the query. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be a whole number' })
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'skip must be a whole number' })
  @Min(0)
  skip?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
