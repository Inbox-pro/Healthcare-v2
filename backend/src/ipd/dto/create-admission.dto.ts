import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateAdmissionDto {
  @IsString()
  @IsNotEmpty({ message: 'patientId is required' })
  patientId!: string;

  @IsString()
  @IsOptional()
  doctorId?: string;

  @IsString()
  @IsOptional()
  departmentId?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  admissionDate?: string;

  @IsString()
  @IsOptional()
  admissionTime?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Emergency', 'Planned', 'Referral', 'Transfer'], {
    message: 'admissionType must be Emergency, Planned, Referral, or Transfer',
  })
  admissionType?: string = 'Planned';

  @IsString()
  @IsNotEmpty({ message: 'reasonForAdmission is required' })
  reasonForAdmission!: string;

  @IsString()
  @IsOptional()
  admissionDiagnosis?: string;

  @IsString()
  @IsOptional()
  roomId?: string;

  @IsString()
  @IsOptional()
  bedId?: string;

  @IsString()
  @IsOptional()
  assignedNurseId?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  initialDeposit?: number;

  @IsString()
  @IsOptional()
  attendantName?: string;

  @IsString()
  @IsOptional()
  attendantPhone?: string;

  @IsBoolean()
  @IsOptional()
  insuranceCovered?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}
