import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  APPOINTMENT_STATUSES,
  AppointmentStatus,
} from '../../database/constants/hms.constants';

export class UpdateAppointmentStatusDto {
  @IsNotEmpty({ message: 'Appointment status is required' })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const s = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (s === 'in_progress' || s === 'in_consultation' || s === 'inconsultation' || s === 'inprogress') {
      return 'In Consultation';
    }
    if (s === 'completed') {
      return 'Completed';
    }
    if (s === 'waiting' || s === 'checked_in' || s === 'checkedin') {
      return 'Checked-in';
    }
    if (s === 'scheduled') {
      return 'Scheduled';
    }
    if (s === 'confirmed') {
      return 'Confirmed';
    }
    if (s === 'cancelled' || s === 'canceled') {
      return 'Cancelled';
    }
    if (s === 'no_show' || s === 'noshow') {
      return 'No-show';
    }
    return value;
  })
  @IsEnum(APPOINTMENT_STATUSES, {
    message: `status must be one of: ${APPOINTMENT_STATUSES.join(', ')}`,
  })
  status!: AppointmentStatus;

  @IsOptional()
  @IsString()
  cancelReason?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  patientCustomId?: string;

  @IsOptional()
  @IsString()
  patientCode?: string;

  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @IsOptional()
  @IsString()
  clinicalNotes?: string;

  @IsOptional()
  @IsString()
  diagnosis?: string;

  @IsOptional()
  @IsString()
  icd10Code?: string;

  @IsOptional()
  @IsString()
  followUpDate?: string;
}
