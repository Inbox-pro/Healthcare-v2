import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate } from '../../common/validators/calendar-date.validator';
import { OT_STATUSES } from '../ot-schedule';
import { IsOtTime } from './ot-validators';

/** Statuses a booking may be created with; the surgery cannot be created as already done. */
export const OT_CREATE_STATUSES = ['Scheduled', 'In Preparation'] as const;

export class CreateOtDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  theatreNumber: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  procedureName: string;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  surgeryName?: string;

  /** Patient id or patient code; must belong to the hospital the surgery is booked in. */
  @IsString()
  @IsNotEmpty()
  patientId: string;

  /** Display only; the patient's name is always taken from the patient record. */
  @IsString()
  @IsOptional()
  patientName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  leadSurgeon?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  leadSurgeonId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  anesthetist?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  anesthetistId?: string;

  @IsOptional()
  @IsCalendarDate()
  scheduledDate?: string;

  @IsOptional()
  @IsOtTime()
  scheduledTime?: string;

  @IsOptional()
  @IsOtTime()
  startTime?: string;

  @IsOptional()
  @IsOtTime()
  endTime?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  durationMinutes?: number;

  @IsOptional()
  @IsIn(OT_CREATE_STATUSES as unknown as string[], {
    message: `status must be one of: ${OT_CREATE_STATUSES.join(', ')}`,
  })
  status?: string;

  @IsBoolean()
  @IsOptional()
  preOpChecklistComplete?: boolean;

  @IsBoolean()
  @IsOptional()
  pacClearance?: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  preOpDiagnosis?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  postOpDiagnosis?: string;

  @IsString()
  @IsOptional()
  @MaxLength(10000)
  surgicalNotes?: string;

  /** Super Admin only; other users always book in their own hospital. */
  @IsString()
  @IsOptional()
  hospitalId?: string;
}

export { OT_STATUSES };
