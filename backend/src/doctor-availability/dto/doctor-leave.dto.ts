import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsCalendarDate, IsOnOrAfter } from './schedule-validators';

export class DoctorLeaveDto {
  @IsCalendarDate({ message: 'Leave start date must be a valid date (YYYY-MM-DD)' })
  startDate!: string;

  @IsCalendarDate({ message: 'Leave end date must be a valid date (YYYY-MM-DD)' })
  @IsOnOrAfter('startDate', { message: 'Leave end date must be on or after the start date' })
  endDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'Reason for leave is required' })
  @MaxLength(500)
  reason!: string;

  @IsEnum(['Leave', 'Holiday', 'Emergency Off'], {
    message: 'type must be Leave, Holiday, or Emergency Off',
  })
  type!: string;
}
