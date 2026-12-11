import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DoctorLeaveDto } from './doctor-leave.dto';
import { IsClockTime, IsClockTimeOrEmpty, IsWorkingDays } from './schedule-validators';

export class UpdateDoctorAvailabilityDto {
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  blockReason?: string;

  @IsOptional()
  @IsWorkingDays()
  workingDays?: string[];

  @IsOptional()
  @IsClockTime('startTime')
  startTime?: string;

  @IsOptional()
  @IsClockTime('endTime')
  endTime?: string;

  @IsOptional()
  @IsClockTimeOrEmpty('breakStartTime')
  breakStartTime?: string;

  @IsOptional()
  @IsClockTimeOrEmpty('breakEndTime')
  breakEndTime?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  slotDurationMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  appointmentCapacity?: number;

  @IsOptional()
  @IsBoolean()
  emergencyAvailability?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(366)
  @ValidateNested({ each: true })
  @Type(() => DoctorLeaveDto)
  leaves?: DoctorLeaveDto[];
}
