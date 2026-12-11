import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsCalendarDate } from '../../common/validators/calendar-date.validator';
import { CLAIM_CREATE_STATUSES, MAX_CLAIM_AMOUNT } from '../claim-workflow';

export class CreateClaimDto {
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsString()
  @IsOptional()
  patientName?: string;

  @IsString()
  @IsOptional()
  patientCustomId?: string;

  @IsString()
  @IsOptional()
  patientCode?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  insuranceCompany: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  insuranceProvider?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  policyNumber: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  treatmentType?: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'claimAmount must be an amount with at most 2 decimals' })
  @Min(0.01, { message: 'claimAmount must be greater than zero' })
  @Max(MAX_CLAIM_AMOUNT)
  claimAmount: number;

  /** A new claim has not been adjudicated: only 0 is accepted. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(0, { message: 'approvedAmount is set when the claim is approved, not when it is created' })
  @IsOptional()
  approvedAmount?: number;

  @IsString()
  @IsOptional()
  invoiceId?: string;

  @IsOptional()
  @IsCalendarDate()
  submissionDate?: string;

  @IsOptional()
  @IsIn(CLAIM_CREATE_STATUSES as unknown as string[], {
    message: `A new claim's status must be one of: ${CLAIM_CREATE_STATUSES.join(', ')}`,
  })
  status?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  tpaRemarks?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  @IsOptional()
  hospitalId?: string;
}
