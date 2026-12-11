import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  MaxLength,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  LAB_ABNORMAL_FLAGS,
  LabAbnormalFlag,
} from '../../database/constants/hms.constants';
import { LabResultItemDto } from './create-lab-result.dto';

export class UpdateLabResultDto {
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
  abnormalFlag?: LabAbnormalFlag;

  /** Replaces all result parameters when given. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => LabResultItemDto)
  items?: LabResultItemDto[];

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Alias of notes. */
  @IsOptional()
  @IsString()
  findings?: string;

  /** Stored as the result's remarks. */
  @IsOptional()
  @IsString()
  technicianNotes?: string;

  /** Stored as the result's interpretation. */
  @IsOptional()
  @IsString()
  pathologistComments?: string;

  /** Overrides the abnormal flag derived from abnormalFlag and the items. */
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;

  /** Required to correct a Verified or Finalized result; recorded in the remarks. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  correctionReason?: string;
}
