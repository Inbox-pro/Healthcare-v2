import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateIpdVitalsDto {
  @IsNumber()
  @Min(30, { message: 'temperature must be at least 30°C' })
  @Max(45, { message: 'temperature must be at most 45°C' })
  @IsOptional()
  temperature?: number;

  @IsNumber()
  @Min(20, { message: 'pulse must be at least 20 bpm' })
  @Max(300, { message: 'pulse must be at most 300 bpm' })
  @IsOptional()
  pulse?: number;

  @IsNumber()
  @Min(5, { message: 'respiratoryRate must be at least 5' })
  @Max(100, { message: 'respiratoryRate must be at most 100' })
  @IsOptional()
  respiratoryRate?: number;

  @IsString()
  @IsOptional()
  bloodPressure?: string;

  @IsNumber()
  @Min(40)
  @Max(300)
  @IsOptional()
  bloodPressureSystolic?: number;

  @IsNumber()
  @Min(30)
  @Max(200)
  @IsOptional()
  bloodPressureDiastolic?: number;

  @IsNumber()
  @Min(50, { message: 'oxygenSaturation must be at least 50%' })
  @Max(100, { message: 'oxygenSaturation must be at most 100%' })
  @IsOptional()
  oxygenSaturation?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  weight?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  height?: number;

  @IsNumber()
  @Min(0)
  @Max(10, { message: 'painScore must be between 0 and 10' })
  @IsOptional()
  painScore?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  correctionReason?: string;
}
