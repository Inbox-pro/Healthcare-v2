import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  EMERGENCY_SETTABLE_STATUSES,
  EMERGENCY_TRANSFER_DESTINATIONS,
  WARD_TYPES,
} from '../../database/constants/hms.constants';
import { EmergencyVitalsDto, TRIAGE_PRIORITIES } from './create-emergency.dto';

const STATUS_MESSAGE = `status must be one of: ${EMERGENCY_SETTABLE_STATUSES.join(', ')} (use the transfer endpoint to transfer)`;

export class UpdateEmergencyStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(EMERGENCY_SETTABLE_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
  status!: string;
}

export class UpdateEmergencyTriageDto {
  @IsOptional()
  @IsIn(TRIAGE_PRIORITIES as unknown as string[], {
    message: 'triagePriority must be Critical, High, Medium, or Low',
  })
  triagePriority?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyVitalsDto)
  vitals?: EmergencyVitalsDto;

  @IsOptional()
  @IsIn(EMERGENCY_SETTABLE_STATUSES as unknown as string[], { message: STATUS_MESSAGE })
  status?: string;
}

export class TransferEmergencyDto {
  @IsNotEmpty({ message: 'Transfer destination is required (IPD, ICU, OT or External)' })
  @IsIn(EMERGENCY_TRANSFER_DESTINATIONS as unknown as string[], {
    message: `destination must be one of: ${EMERGENCY_TRANSFER_DESTINATIONS.join(', ')}`,
  })
  destination!: string;

  /** Expected ward of the destination bed; checked against the bed when one is given. */
  @IsOptional()
  @IsEnum(WARD_TYPES, { message: `wardType must be one of: ${WARD_TYPES.join(', ')}` })
  wardType?: string;

  /** A bed in the case's hospital; it must be Available. */
  @IsOptional()
  @IsString()
  bedId?: string;

  /** Handover notes, kept in the transfer audit record. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
