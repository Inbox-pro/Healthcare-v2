import { IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CLAIM_STATUSES, MAX_CLAIM_AMOUNT } from '../claim-workflow';

const STATUS_MESSAGE = `status must be one of: ${CLAIM_STATUSES.join(', ')}`;

export class UpdateClaimDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  insuranceCompany?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  policyNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  treatmentType?: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'claimAmount must be an amount with at most 2 decimals' })
  @Min(0.01, { message: 'claimAmount must be greater than zero' })
  @Max(MAX_CLAIM_AMOUNT)
  @IsOptional()
  claimAmount?: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'approvedAmount must be an amount with at most 2 decimals' })
  @Min(0)
  @Max(MAX_CLAIM_AMOUNT)
  @IsOptional()
  approvedAmount?: number;

  @IsOptional()
  @IsIn(CLAIM_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
  status?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  tpaRemarks?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateClaimStatusDto {
  @IsIn(CLAIM_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
  status: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'approvedAmount must be an amount with at most 2 decimals' })
  @Min(0)
  @Max(MAX_CLAIM_AMOUNT)
  @IsOptional()
  approvedAmount?: number;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  tpaRemarks?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  denialReason?: string;
}
