import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BED_STATUSES,
  BedStatus,
  WARD_TYPES,
  WardType,
} from '../../database/constants/hms.constants';

export class UpdateBedDto {
  @IsOptional()
  @IsString()
  bedNumber?: string;

  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString()
  roomNumber?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsEnum(WARD_TYPES, {
    message: `wardType must be one of: ${WARD_TYPES.join(', ')}`,
  })
  wardType?: WardType;

  /** Alias of wardType. */
  @IsOptional()
  @IsEnum(WARD_TYPES, {
    message: `ward must be one of: ${WARD_TYPES.join(', ')}`,
  })
  ward?: WardType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  floor?: number;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailyRate?: number;

  @IsOptional()
  @IsEnum(BED_STATUSES, {
    message: `status must be one of: ${BED_STATUSES.join(', ')}`,
  })
  status?: BedStatus;

  @IsOptional()
  @IsBoolean()
  hasOxygen?: boolean;

  @IsOptional()
  @IsBoolean()
  hasVentilator?: boolean;

  @IsOptional()
  @IsString()
  hospitalId?: string;

}
