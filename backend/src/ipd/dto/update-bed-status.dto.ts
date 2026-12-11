import { IsEnum, IsNotEmpty } from 'class-validator';
import {
  BED_STATUSES,
  BedStatus,
} from '../../database/constants/hms.constants';

export class UpdateBedStatusDto {
  @IsNotEmpty({ message: 'status is required' })
  @IsEnum(BED_STATUSES, {
    message: `status must be one of: ${BED_STATUSES.join(', ')}`,
  })
  status!: BedStatus;
}

