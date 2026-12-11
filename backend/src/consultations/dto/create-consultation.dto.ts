import { Type } from 'class-transformer';
import { IsCalendarDate } from '../../common/validators/calendar-date.validator';
import { IsConsultationStatus } from './consultation-status.decorator';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class ConsultationMedicineItemDto {
  @IsOptional()
  @IsString()
  medicineId?: string;

  @IsString()
  @IsNotEmpty({ message: 'medicineName is required' })
  medicineName!: string;

  @IsString()
  @IsNotEmpty({ message: 'dosage is required' })
  dosage!: string;

  @IsString()
  @IsNotEmpty({ message: 'frequency is required' })
  frequency!: string;

  @IsString()
  @IsNotEmpty({ message: 'duration is required' })
  duration!: string;

  @IsOptional()
  @IsString()
  route?: string = 'Oral';

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsNumber()
  @Min(1, { message: 'quantity must be at least 1' })
  quantity?: number = 1;
}

export class ConsultationLabInvestigationDto {
  @IsOptional()
  @IsString()
  testId?: string;

  @IsString()
  @IsNotEmpty({ message: 'testName is required for lab investigation' })
  testName!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  priority?: string = 'Normal';

  @IsOptional()
  @IsString()
  clinicalNotes?: string;
}

export class ConsultationRadiologyInvestigationDto {
  @IsOptional()
  @IsString()
  testId?: string;

  @IsString()
  @IsNotEmpty({ message: 'testName is required for radiology investigation' })
  testName!: string;

  @IsOptional()
  @IsString()
  modality?: string = 'X-Ray';

  @IsOptional()
  @IsString()
  bodyPart?: string = 'Chest';

  @IsOptional()
  @IsString()
  priority?: string = 'Routine';

  @IsOptional()
  @IsString()
  clinicalIndication?: string;
}

export class CreateConsultationDto {
  @IsString()
  @IsNotEmpty({ message: 'patientId is required' })
  patientId!: string;

  @IsOptional()
  @IsString({ message: 'doctorId must be a valid identifier string' })
  doctorId?: string;

  @IsOptional()
  @IsString()
  appointmentId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsCalendarDate({ message: 'Consultation date is required (YYYY-MM-DD)' })
  date!: string;

  @IsString()
  @IsNotEmpty({ message: 'Chief complaint is required' })
  chiefComplaint!: string;

  @IsOptional()
  @IsString()
  historyOfPresentIllness?: string;

  @IsOptional()
  @IsString()
  clinicalNotes?: string;

  @IsOptional()
  @IsString()
  assessment?: string;

  @IsString()
  @IsNotEmpty({ message: 'Diagnosis is required' })
  diagnosis!: string;

  @IsOptional()
  @IsString()
  icd10Code?: string;

  @IsOptional()
  @IsString()
  treatmentPlan?: string;

  @IsOptional()
  @IsCalendarDate({ message: 'followUpDate must be a valid date (YYYY-MM-DD)' })
  followUpDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  followUpDays?: number;

  @IsOptional()
  @IsConsultationStatus(['Draft', 'In Progress', 'Completed'])
  status?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsultationMedicineItemDto)
  medicines?: ConsultationMedicineItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsultationLabInvestigationDto)
  labInvestigations?: ConsultationLabInvestigationDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ConsultationRadiologyInvestigationDto)
  radiologyInvestigations?: ConsultationRadiologyInvestigationDto[];
}
