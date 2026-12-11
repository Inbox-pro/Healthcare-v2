import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  RADIOLOGY_MODALITIES,
  RadiologyModality,
} from '../../database/constants/hms.constants';

export class CreateImagingTestDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsEnum(RADIOLOGY_MODALITIES, {
    message: `modality must be one of: ${RADIOLOGY_MODALITIES.join(', ')}`,
  })
  modality!: RadiologyModality;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsNotEmpty()
  bodyPart!: string;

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
}
