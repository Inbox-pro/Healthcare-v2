import { IsEnum, IsNotEmpty } from 'class-validator';
import {
  PATIENT_STATUSES,
  PatientStatus,
} from '../../database/constants/hms.constants';

export class UpdatePatientStatusDto {
  @IsNotEmpty({ message: 'Patient status is required' })
  @IsEnum(PATIENT_STATUSES, {
    message: `status must be one of: ${PATIENT_STATUSES.join(', ')}`,
  })
  status!: PatientStatus;
}
