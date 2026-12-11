import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { LAB_ORDER_STATUSES } from '../../database/constants/hms.constants';
import { LAB_PRIORITIES } from '../lab-workflow';

export class UpdateLabOrderDto {
  /** Follows the same transition rules as PATCH /orders/:id/status. */
  @IsOptional()
  @IsIn(LAB_ORDER_STATUSES as unknown as string[], {
    message: `status must be one of: ${LAB_ORDER_STATUSES.join(', ')}`,
  })
  status?: string;

  @IsOptional()
  @IsIn(LAB_PRIORITIES as unknown as string[], { message: `priority must be one of: ${LAB_PRIORITIES.join(', ')}` })
  priority?: string;

  /** Alias of clinicalNotes. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  clinicalNotes?: string;
}
