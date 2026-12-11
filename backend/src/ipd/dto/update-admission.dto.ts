import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateAdmissionDto {
  @IsString()
  @IsOptional()
  reasonForAdmission?: string;

  @IsString()
  @IsOptional()
  admissionDiagnosis?: string;

  @IsString()
  @IsOptional()
  doctorNotes?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  attendantName?: string;

  @IsString()
  @IsOptional()
  attendantPhone?: string;

  @IsBoolean()
  @IsOptional()
  insuranceCovered?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  initialDeposit?: number;

  @IsString()
  @IsOptional()
  assignedNurseId?: string;
}
