import { IsBoolean, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class HospitalQueryDto {
  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Active', 'Inactive', 'Suspended'])
  status?: string;

  // Query strings arrive as text; @Type(() => Boolean) would turn 'false' into true
  // (any non-empty string is truthy). Parse explicitly; anything else fails @IsBoolean.
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    if (value === undefined || value === null || value === '') return undefined;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  limit?: number;
}
