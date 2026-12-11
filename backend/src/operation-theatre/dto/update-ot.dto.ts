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

const STATUS_MESSAGE = `status must be one of: ${OT_STATUSES.join(', ')}`;

export class UpdateOtDto {
  @IsString()
  @IsOptional()
  @IsNotEmpty()
  @MaxLength(100)
  theatreNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  procedureName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  surgeryName?: string;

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
  @IsIn(OT_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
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

  /** Replaces the surgical notes (the status endpoint appends instead). */
  @IsString()
  @IsOptional()
  @MaxLength(10000)
  surgicalNotes?: string;
}

export class UpdateOtStatusDto {
  @IsIn(OT_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
  status: string;

  /** Appended to the surgical notes with the status change; never replaces them. */
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  surgicalNotes?: string;
}

export class UpdateOtChecklistDto {
  @IsBoolean()
  @IsOptional()
  preOpChecklistComplete?: boolean;

  @IsBoolean()
  @IsOptional()
  pacClearance?: boolean;
}
