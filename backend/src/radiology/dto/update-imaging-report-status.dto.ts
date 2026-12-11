import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateImagingReportStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(['Reviewed', 'Completed'], {
    message: 'status must be Reviewed or Completed',
  })
  status!: string;

  @IsString()
  @IsOptional()
  remarks?: string;
}
