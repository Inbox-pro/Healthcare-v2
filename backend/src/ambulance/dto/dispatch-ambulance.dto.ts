import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class DispatchAmbulanceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  destination: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  patientName?: string;

  /** Emergency case id or code (EMG-…); must be a case of the ambulance's hospital. */
  @IsString()
  @IsOptional()
  emergencyId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}
