import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { AMBULANCE_EQUIPMENT_LEVELS, AMBULANCE_STATUSES } from '../../database/constants/hms.constants';
import { AMBULANCE_LEVEL_MESSAGE, AMBULANCE_STATUS_MESSAGE, VEHICLE_NUMBER_PATTERN } from './create-ambulance.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class UpdateAmbulanceDto {
  @Transform(trim)
  @IsString()
  @IsOptional()
  @Matches(VEHICLE_NUMBER_PATTERN, { message: 'vehicleNumber may contain letters, digits, spaces and dashes (2-30)' })
  vehicleNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  driverName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  driverPhone?: string;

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
  @IsIn(AMBULANCE_STATUSES as unknown as string[], { message: AMBULANCE_STATUS_MESSAGE })
  status?: string;

  /** false deactivates (like DELETE); true restores a deactivated unit. */
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateAmbulanceStatusDto {
  @IsNotEmpty()
  @IsIn(AMBULANCE_STATUSES as unknown as string[], { message: AMBULANCE_STATUS_MESSAGE })
  status: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  location?: string;
}
