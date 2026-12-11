import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateDischargeSummaryDto {
  @IsString()
  @IsNotEmpty({ message: 'dischargeDate is required' })
  dischargeDate!: string;

  @IsString()
  @IsOptional()
  @IsIn(['Normal', 'Against Medical Advice', 'Referred', 'Absconded', 'Deceased'], {
    message: 'dischargeType must be valid',
  })
  dischargeType?: string = 'Normal';

  @IsString()
  @IsNotEmpty({ message: 'finalDiagnosis is required' })
  finalDiagnosis!: string;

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
  conditionAtDischarge?: string = 'Stable';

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

  @IsString()
  @IsOptional()
  @IsIn(['Draft', 'Approved', 'Finalized', 'Discharged'], {
    message: 'status must be Draft, Approved, Finalized, or Discharged',
  })
  status?: string = 'Draft';
}
