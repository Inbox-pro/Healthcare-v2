import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import {
  RADIOLOGY_STATUSES,
  RadiologyStatus,
} from '../../database/constants/hms.constants';

export class UpdateImagingOrderStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(RADIOLOGY_STATUSES as unknown as string[], {
    message: `status must be one of: ${RADIOLOGY_STATUSES.join(', ')}`,
  })
  status!: RadiologyStatus;

  @IsString()
  @IsOptional()
  reason?: string;
}
