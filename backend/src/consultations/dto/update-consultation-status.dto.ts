import { IsNotEmpty } from 'class-validator';
import { CONSULTATION_STATUSES } from '../consultation-status';
import { IsConsultationStatus } from './consultation-status.decorator';

export class UpdateConsultationStatusDto {
  @IsNotEmpty({ message: 'status is required' })
  @IsConsultationStatus(CONSULTATION_STATUSES)
  status!: string;
}
