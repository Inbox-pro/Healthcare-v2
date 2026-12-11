import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import {
  LAB_ORDER_STATUSES,
  LabOrderStatus,
} from '../../database/constants/hms.constants';

export class UpdateLabOrderStatusDto {
  @IsEnum(LAB_ORDER_STATUSES, {
    message: `status must be one of: ${LAB_ORDER_STATUSES.join(', ')}`,
  })
  @IsNotEmpty({ message: 'status is required' })
  status!: LabOrderStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}
