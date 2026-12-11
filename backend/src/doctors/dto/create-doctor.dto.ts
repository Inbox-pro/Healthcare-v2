import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateDoctorDto {
  @IsString()
  @IsNotEmpty({ message: 'Doctor custom ID is required (e.g. DOC-201)' })
  customId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Doctor name is required' })
  name!: string;

  @IsOptional()
  @IsString()
  title?: string;

  // `specialty` / `qualifications` are accepted aliases (the API returns both spellings).
  // Exactly one of each pair is required; the canonical field wins when both are sent.
  @ValidateIf((o) => o.specialty === undefined)
  @IsString()
  @IsNotEmpty({ message: 'Specialization is required' })
  specialization?: string;

  @ValidateIf((o) => o.specialization === undefined)
  @IsString()
  @IsNotEmpty({ message: 'Specialization is required' })
  specialty?: string;

  @ValidateIf((o) => o.qualifications === undefined)
  @IsString()
  @IsNotEmpty({ message: 'Qualification is required' })
  qualification?: string;

  @ValidateIf((o) => o.qualification === undefined)
  @IsString()
  @IsNotEmpty({ message: 'Qualification is required' })
  qualifications?: string;

  @IsString()
  @IsNotEmpty({ message: 'Department is required' })
  department!: string;

  @IsOptional()
  @IsString({ message: 'departmentId must be a valid identifier string' })
  departmentId?: string;

  @IsOptional()
  @IsString({ message: 'hospitalId must be a valid string identifier' })
  hospitalId?: string;

  @IsOptional()
  @IsString({ message: 'userId must be a valid identifier string' })
  userId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  experienceYears?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  consultationFee?: number;

  @IsEmail({}, { message: 'Valid email address required' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone!: string;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsString()
  avatar?: string;

  @IsOptional()
  @IsString()
  roomNumber?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scheduleDays?: string[];

  @IsOptional()
  @IsString()
  workingHours?: string;

  @IsOptional()
  @IsString()
  opdTimings?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  opdDays?: string[];

  @IsOptional()
  @IsString()
  licenseNumber?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5, { message: 'Rating must not exceed 5.0' })
  rating?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalConsultations?: number;

  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @IsOptional()
  @IsString()
  blockReason?: string;
}
