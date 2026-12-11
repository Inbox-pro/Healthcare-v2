import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { AMBULANCE_EQUIPMENT_LEVELS, AMBULANCE_STATUSES } from '../../database/constants/hms.constants';

export const AMBULANCE_STATUS_MESSAGE = `status must be one of: ${AMBULANCE_STATUSES.join(', ')}`;
export const AMBULANCE_LEVEL_MESSAGE = `must be one of: ${AMBULANCE_EQUIPMENT_LEVELS.join(', ')}`;
/** Registration plates: letters, digits, spaces and dashes. */
export const VEHICLE_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]{1,29}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** New units start Available or in Maintenance; dispatch goes through the dispatch flow. */
export const AMBULANCE_CREATE_STATUSES = ['Available', 'Maintenance'] as const;

export class CreateAmbulanceDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @Matches(VEHICLE_NUMBER_PATTERN, { message: 'vehicleNumber may contain letters, digits, spaces and dashes (2-30)' })
  vehicleNumber: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  driverName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  driverPhone: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  paramedicName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  model?: string;

  @IsOptional()
  @IsIn(AMBULANCE_EQUIPMENT_LEVELS as unknown as string[], { message: `type ${AMBULANCE_LEVEL_MESSAGE}` })
  type?: string;

  @IsOptional()
  @IsIn(AMBULANCE_EQUIPMENT_LEVELS as unknown as string[], { message: `equipmentLevel ${AMBULANCE_LEVEL_MESSAGE}` })
  equipmentLevel?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  currentLocation?: string;

  @IsOptional()
  @IsIn(AMBULANCE_CREATE_STATUSES as unknown as string[], {
    message: `status must be one of: ${AMBULANCE_CREATE_STATUSES.join(', ')}`,
  })
  status?: string;

  /** Super Admin only; other users always create units in their own hospital. */
  @IsString()
  @IsOptional()
  hospitalId?: string;
}
