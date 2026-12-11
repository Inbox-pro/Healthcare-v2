import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  INVENTORY_CATEGORIES,
  INVENTORY_STATUSES,
  InventoryCategory,
  InventoryStatus,
} from '../../database/constants/hms.constants';

export class InventoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsEnum(INVENTORY_CATEGORIES)
  category?: InventoryCategory;

  @IsOptional()
  @IsEnum(INVENTORY_STATUSES)
  status?: InventoryStatus;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  lowStock?: boolean;

  @IsOptional()
  @IsString()
  search?: string;
}
