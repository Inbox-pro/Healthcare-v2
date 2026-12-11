import { IsCalendarDate } from '../../common/validators/calendar-date.validator';
import { CONSULTATION_STATUSES } from '../consultation-status';
import { IsConsultationStatus } from './consultation-status.decorator';
import {
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateConsultationDto {
  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  doctorId?: string;

  @IsOptional()
  @IsString()
  appointmentId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsCalendarDate({ message: 'date must be a valid date (YYYY-MM-DD)' })
  date?: string;

  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @IsOptional()
  @IsString()
  historyOfPresentIllness?: string;

  @IsOptional()
  @IsString()
  assessment?: string;

  @IsOptional()
  @IsString()
  diagnosis?: string;

  @IsOptional()
  @IsString()
  icd10Code?: string;

  @IsOptional()
  @IsString()
  treatmentPlan?: string;

  /** Stored clinical notes. treatmentPlan is an alias for the same column; this wins if both are sent. */
  @IsOptional()
  @IsString()
  clinicalNotes?: string;

  /** Explicit follow-up date; takes precedence over followUpDays. */
  @IsOptional()
  @IsCalendarDate({ message: 'followUpDate must be a valid date (YYYY-MM-DD)' })
  followUpDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  followUpDays?: number;

  @IsOptional()
  @IsConsultationStatus(CONSULTATION_STATUSES)
  status?: string;
}
