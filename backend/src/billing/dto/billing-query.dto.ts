import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { INVOICE_STATUS_FILTERS } from '../billing-money';

export class BillingQueryDto {
  @IsString()
  @IsOptional()
  patientId?: string;

  @IsOptional()
  @IsIn(INVOICE_STATUS_FILTERS as unknown as string[], {
    message: `paymentStatus must be one of: ${INVOICE_STATUS_FILTERS.join(', ')}`,
  })
  paymentStatus?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  search?: string;

  /** Page size, 1-100 (default 50). Non-numeric values are rejected instead of crashing the query. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be a whole number' })
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'skip must be a whole number' })
  @Min(0)
  skip?: number;
}

export class PaymentQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be a whole number' })
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'skip must be a whole number' })
  @Min(0)
  skip?: number;

  @IsString()
  @IsOptional()
  invoiceId?: string;

  @IsString()
  @IsOptional()
  patientId?: string;
}
