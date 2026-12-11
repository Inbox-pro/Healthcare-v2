import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min,
  IsIn,
} from 'class-validator';

export class CreateBatchDto {
  @IsString()
  @IsNotEmpty({ message: 'Medicine ID is required' })
  medicineId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Batch number is required' })
  batchNumber!: string;

  @IsString()
  @IsNotEmpty({ message: 'Expiry date is required (YYYY-MM-DD)' })
  expiryDate!: string;

  @IsOptional()
  @IsString()
  supplierId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  purchasePrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Initial quantity must be at least 1' })
  initialQuantity!: number;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}

export class CreateStockMovementDto {
  @IsString()
  @IsNotEmpty({ message: 'Medicine ID is required' })
  medicineId!: string;

  @IsOptional()
  @IsString()
  batchId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Movement type is required' })
  @IsIn(['STOCK_IN', 'DISPENSE', 'ADJUSTMENT_ADD', 'ADJUSTMENT_SUB', 'RETURN'], {
    message: 'movementType must be one of: STOCK_IN, DISPENSE, ADJUSTMENT_ADD, ADJUSTMENT_SUB, RETURN',
  })
  movementType!: 'STOCK_IN' | 'DISPENSE' | 'ADJUSTMENT_ADD' | 'ADJUSTMENT_SUB' | 'RETURN';

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Quantity must be at least 1' })
  quantity!: number;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
