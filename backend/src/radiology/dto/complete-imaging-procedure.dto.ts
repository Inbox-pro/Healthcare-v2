import { IsOptional, IsString } from 'class-validator';

export class CompleteImagingProcedureDto {
  @IsString()
  @IsOptional()
  completedAt?: string;

  @IsString()
  @IsOptional()
  performedBy?: string;

  @IsString()
  @IsOptional()
  procedureNotes?: string;
}
