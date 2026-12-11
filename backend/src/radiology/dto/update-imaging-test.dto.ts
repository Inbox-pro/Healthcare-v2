import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  RADIOLOGY_MODALITIES,
  RadiologyModality,
} from '../../database/constants/hms.constants';

export class UpdateImagingTestDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsEnum(RADIOLOGY_MODALITIES, {
    message: `modality must be one of: ${RADIOLOGY_MODALITIES.join(', ')}`,
  })
  @IsOptional()
  modality?: RadiologyModality;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  bodyPart?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  preparationInstructions?: string;

  @IsString()
  @IsOptional()
  contraindications?: string;

  @IsString()
  @IsOptional()
  turnaroundTime?: string;

  @IsNumber()
  @Min(0, { message: 'price must not be negative' })
  @IsOptional()
  price?: number;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsBoolean()
  @IsOptional()
  isArchived?: boolean;
}
