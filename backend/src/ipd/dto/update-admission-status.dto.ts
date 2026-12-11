import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import {
  INPATIENT_STATUSES,
  InpatientStatus,
} from '../../database/constants/hms.constants';

export class UpdateAdmissionStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(INPATIENT_STATUSES as unknown as string[], {
    message: `status must be one of: ${INPATIENT_STATUSES.join(', ')}`,
  })
  status!: InpatientStatus;

  @IsString()
  @IsOptional()
  reason?: string;
}
