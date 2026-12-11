import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateImagingReportDto {
  @IsString()
  @IsOptional()
  findings?: string;

  @IsString()
  @IsOptional()
  impression?: string;

  @IsString()
  @IsOptional()
  recommendations?: string;

  @IsBoolean()
  @IsOptional()
  criticalFinding?: boolean;

  @IsString()
  @IsOptional()
  dicomStudyInstanceUid?: string;

  @IsString()
  @IsOptional()
  correctionReason?: string;
}
