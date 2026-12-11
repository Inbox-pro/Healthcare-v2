import { IsEnum, IsNotEmpty } from 'class-validator';
import {
  PRESCRIPTION_STATUSES,
  PrescriptionStatus,
} from '../../database/constants/hms.constants';

export class UpdatePrescriptionStatusDto {
  @IsNotEmpty({ message: 'status is required' })
  @IsEnum(PRESCRIPTION_STATUSES, {
    message: `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
  })
  status!: PrescriptionStatus;
}
