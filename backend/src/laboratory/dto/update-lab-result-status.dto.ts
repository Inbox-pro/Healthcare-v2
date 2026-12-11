import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { LAB_RESULT_STATUSES } from '../lab-workflow';

export class UpdateLabResultStatusDto {
  @IsNotEmpty({ message: 'status is required' })
  @IsIn(LAB_RESULT_STATUSES as unknown as string[], {
    message: `status must be one of: ${LAB_RESULT_STATUSES.join(', ')}`,
  })
  status!: string;

  /** Appended to the result's remarks with who changed the status and when. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;

  /** Alias of remarks (the UI sends notes). */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
