import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateLabTestDto {
  @IsString()
  @IsNotEmpty({ message: 'Lab test name is required' })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Lab test code is required' })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: 'Lab test category is required' })
  category!: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  specimenType?: string = 'Blood';

  @IsOptional()
  @IsString()
  sampleType?: string;

  @IsOptional()
  parameters?: any[];

  @IsOptional()
  @IsString()
  preparationInstructions?: string;

  @IsOptional()
  @IsString()
  turnaroundTime?: string = '24 hours';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Price must be non-negative' })
  price?: number = 0;

  @IsOptional()
  @IsString()
  normalRange?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
