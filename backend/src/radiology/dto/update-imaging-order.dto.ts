import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateImagingOrderDto {
  @IsString()
  @IsOptional()
  @IsIn(['Routine', 'Urgent', 'STAT'], {
    message: 'priority must be Routine, Urgent, or STAT',
  })
  priority?: string;

  @IsString()
  @IsOptional()
  clinicalIndication?: string;

  @IsString()
  @IsOptional()
  clinicalNotes?: string;

  @IsString()
  @IsOptional()
  scheduledDate?: string;

  @IsString()
  @IsOptional()
  scheduledTime?: string;
}
