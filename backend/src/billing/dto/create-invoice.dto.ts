import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  Max,
  MaxLength,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IsCalendarDate } from '../../common/validators/calendar-date.validator';

export class CreateInvoiceItemDto {
  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsInt({ message: 'quantity must be a whole number' })
  @Min(1)
  @Max(100000)
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'unitPrice must be an amount with at most 2 decimals' })
  @Min(0)
  @Max(100000000)
  unitPrice: number;
}

export class CreateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsString()
  @IsOptional()
  patientName?: string;

  @IsString()
  @IsOptional()
  admissionId?: string;

  @IsOptional()
  @IsCalendarDate()
  issueDate?: string;

  @IsOptional()
  @IsCalendarDate()
  dueDate?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'An invoice must have at least one line item' })
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items: CreateInvoiceItemDto[];

  /** May not exceed the sum of the line items. */
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'discountAmount must be an amount with at most 2 decimals' })
  @Min(0)
  @IsOptional()
  discountAmount?: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'taxAmount must be an amount with at most 2 decimals' })
  @Min(0)
  @IsOptional()
  taxAmount?: number;

  @IsString()
  @IsOptional()
  paymentMethod?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

