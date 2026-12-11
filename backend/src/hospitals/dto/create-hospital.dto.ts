import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateHospitalDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code!: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  tagline?: string;

  @IsString()
  @IsOptional()
  logoUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(250)
  address?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  cityStateZip?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  phone?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  emergencyContact?: string;

  @IsString()
  @IsOptional()
  @MaxLength(5)
  currencySymbol?: string;

  @IsNumber()
  @IsOptional()
  taxRatePercent?: number;

  @IsBoolean()
  @IsOptional()
  enableAutoAppointmentConfirm?: boolean;

  @IsString()
  @IsOptional()
  @IsIn(['light', 'dark'])
  theme?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Active', 'Inactive', 'Suspended'])
  status?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
