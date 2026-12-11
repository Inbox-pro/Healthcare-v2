import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ScheduleImagingOrderDto {
  @IsString()
  @IsNotEmpty({ message: 'scheduledDate is required' })
  scheduledDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'scheduledTime is required' })
  scheduledTime!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}
