import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { IsCalendarDate } from '../../common/validators/calendar-date.validator';

/** Accepted spellings: display ("A+") and stored ("A_POS"). */
export const BLOOD_GROUP_INPUTS = [
  'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-',
  'A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG',
] as const;

/** The largest single adjustment accepted (a typo guard, not a clinical limit). */
export const MAX_BLOOD_UNIT_ADJUSTMENT = 1000;

export class CreateBloodStockDto {
  @IsNotEmpty({ message: 'Blood group is required' })
  @IsIn(BLOOD_GROUP_INPUTS as unknown as string[], {
    message: 'bloodGroup must be one of A+, A-, B+, B-, AB+, AB-, O+, O-',
  })
  bloodGroup!: string;

  @IsInt()
  @Min(0, { message: 'Units must be non-negative' })
  @Max(10000)
  unitsAvailable!: number;

  @IsOptional()
  @IsCalendarDate()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  storageLocation?: string;

  @IsOptional()
  @IsString()
  donorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  status?: string;

  /** Super Admin only; other users always register stock in their own hospital. */
  @IsOptional()
  @IsString()
  hospitalId?: string;
}

export class UpdateBloodStockDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  unitsAvailable?: number;

  @IsOptional()
  @IsCalendarDate()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  storageLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  status?: string;
}

export class AdjustBloodUnitsDto {
  /** Whole units: positive to receive, negative to issue. */
  @IsInt({ message: 'delta must be a whole number of units' })
  @NotEquals(0, { message: 'delta must not be 0' })
  @Min(-MAX_BLOOD_UNIT_ADJUSTMENT)
  @Max(MAX_BLOOD_UNIT_ADJUSTMENT)
  delta!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
