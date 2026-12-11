import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  BLOOD_GROUPS,
  BloodGroup,
  GENDERS,
  Gender,
  PATIENT_STATUSES,
  PatientStatus,
} from '../../database/constants/hms.constants';

/**
 * The UI sends 'all' (or an empty value) for "no filter". Normalize those to undefined
 * before validation so @IsEnum does not reject them.
 */
const allMeansNoFilter = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' || v.toLowerCase() === 'all' ? undefined : v;
};

export class PatientQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'search must not exceed 100 characters' })
  search?: string;

  @IsOptional()
  @Transform(allMeansNoFilter)
  @IsEnum(PATIENT_STATUSES, {
    message: `status must be one of: all, ${PATIENT_STATUSES.join(', ')}`,
  })
  status?: PatientStatus;

  @IsOptional()
  @Transform(allMeansNoFilter)
  @IsEnum(GENDERS, {
    message: `gender must be one of: all, ${GENDERS.join(', ')}`,
  })
  gender?: Gender;

  @IsOptional()
  @Transform(allMeansNoFilter)
  @IsEnum(BLOOD_GROUPS, {
    message: `bloodGroup must be one of: all, ${BLOOD_GROUPS.join(', ')}`,
  })
  bloodGroup?: BloodGroup;

  /** Department id, name or code. */
  @IsOptional()
  @Transform(allMeansNoFilter)
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsString()
  patientId?: string;
}
