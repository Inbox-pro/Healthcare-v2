import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  ValidateNested,
} from 'class-validator';

export class DispenseItemOverrideDto {
  @IsString({ message: 'medicineId must be a valid identifier' })
  @IsNotEmpty({ message: 'medicineId is required' })
  medicineId!: string;

  @Type(() => Number)
  @IsInt({ message: 'quantity must be an integer' })
  @IsPositive({ message: 'quantity must be greater than zero' })
  quantity!: number;
}

export class DispensePrescriptionDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DispenseItemOverrideDto)
  items?: DispenseItemOverrideDto[];

  @IsOptional()
  @IsBoolean()
  allowPartial?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
