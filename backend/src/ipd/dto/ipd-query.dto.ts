import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class IpdQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  /**
   * No default here: each endpoint applies its own (admissions 20 of max 100, beds 200 and
   * rooms 100 of max 500). A fixed default of 20 used to cap the bed board at 20 beds.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  doctorId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  ward?: string;

  @IsOptional()
  @IsString()
  wardType?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  admissionType?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  bedId?: string;

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

  /** Super Admin only: limit a list to one hospital (ignored for everyone else). */
  @IsOptional()
  @IsString()
  hospitalId?: string;

  /** Rooms: ward type filter. */
  @IsOptional()
  @IsString()
  roomType?: string;

  /** Rooms: alias of roomType (what the frontend sends). */
  @IsOptional()
  @IsString()
  type?: string;

  /** Rooms: floor number. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  floor?: number;
}
