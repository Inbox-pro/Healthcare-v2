import { IsOptional, IsString } from 'class-validator';

export class StartImagingProcedureDto {
  @IsString()
  @IsOptional()
  startedAt?: string;

  @IsString()
  @IsOptional()
  performedBy?: string;

  @IsString()
  @IsOptional()
  procedureNotes?: string;
}
