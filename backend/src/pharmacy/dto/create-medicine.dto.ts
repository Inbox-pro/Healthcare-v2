import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  MEDICINE_CATEGORIES,
  MedicineCategory,
} from '../../database/constants/hms.constants';

export class CreateMedicineDto {
  @IsString()
  @IsNotEmpty({ message: 'Medicine name is required' })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Generic name is required' })
  genericName!: string;

  @IsEnum(MEDICINE_CATEGORIES, {
    message: `category must be one of: ${MEDICINE_CATEGORIES.join(', ')}`,
  })
  category!: MedicineCategory;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Manufacturer is required' })
  manufacturer!: string;

  @IsString()
  @IsNotEmpty({ message: 'Batch number is required' })
  batchNumber!: string;

  @IsString()
  @IsNotEmpty({ message: 'Expiry date is required (YYYY-MM-DD)' })
  expiryDate!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Purchase price must be non-negative' })
  purchasePrice!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Selling price must be non-negative' })
  sellingPrice!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Stock quantity cannot be negative' })
  stockQuantity: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStockLevel?: number = 20;

  @IsOptional()
  @IsString()
  unit?: string = 'Tablets';

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
