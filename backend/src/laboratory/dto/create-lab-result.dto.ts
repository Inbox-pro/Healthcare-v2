import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  LAB_ABNORMAL_FLAGS,
  LabAbnormalFlag,
} from '../../database/constants/hms.constants';

export class LabResultItemDto {
  @IsOptional()
  @IsString()
  parameter?: string;

  @IsOptional()
  @IsString()
  parameterName?: string;

  @IsString()
  @IsNotEmpty({ message: 'Result value is required' })
  value!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  numericValue?: number;

  @IsOptional()
  @IsString()
  unit?: string = '';

  @IsOptional()
  @IsString()
  referenceRange?: string = '';

  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean = false;

  @IsOptional()
  @IsBoolean()
  isCritical?: boolean = false;

  @IsOptional()
  @IsString()
  flag?: string;
}

export class CreateLabResultDto {
  @IsOptional()
  @IsString()
  labOrderId?: string;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsString()
  testId?: string;

  @IsOptional()
  @IsString()
  testName?: string;

  @IsOptional()
  @IsString()
  resultValue?: string;

  @IsOptional()
  @IsString()
  resultText?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  referenceRange?: string;

  @IsOptional()
  @IsEnum(LAB_ABNORMAL_FLAGS)
  abnormalFlag?: LabAbnormalFlag = 'Normal';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LabResultItemDto)
  items?: LabResultItemDto[];

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  findings?: string;

  @IsOptional()
  @IsString()
  technicianNotes?: string;

  @IsOptional()
  @IsString()
  pathologistComments?: string;

  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  /** A result is entered as a Draft or straight as Result Ready; later steps use the status endpoint. */
  @IsOptional()
  @IsIn(['Draft', 'Result Ready'], { message: 'status must be Draft or Result Ready' })
  status?: string = 'Result Ready';
}
