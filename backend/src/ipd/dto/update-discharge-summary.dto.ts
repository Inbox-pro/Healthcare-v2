import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateDischargeSummaryDto {
  @IsString()
  @IsOptional()
  dischargeDate?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Normal', 'Against Medical Advice', 'Referred', 'Absconded', 'Deceased'])
  dischargeType?: string;

  @IsString()
  @IsOptional()
  finalDiagnosis?: string;

  @IsString()
  @IsOptional()
  admissionDiagnosis?: string;

  @IsString()
  @IsOptional()
  treatmentSummary?: string;

  @IsString()
  @IsOptional()
  proceduresPerformed?: string;

  @IsString()
  @IsOptional()
  investigationSummary?: string;

  @IsString()
  @IsOptional()
  medicationSummary?: string;

  @IsString()
  @IsOptional()
  conditionAtDischarge?: string;

  @IsString()
  @IsOptional()
  dischargeInstructions?: string;

  @IsString()
  @IsOptional()
  followUpInstructions?: string;

  @IsString()
  @IsOptional()
  followUpDate?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}
