import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ROOM_STATUSES,
  RoomStatus,
  WARD_TYPES,
  WardType,
} from '../../database/constants/hms.constants';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty({ message: 'roomNumber is required' })
  roomNumber!: string;

  @IsOptional()
  @IsString()
  customId?: string;

  @IsOptional()
  @IsEnum(WARD_TYPES, {
    message: `roomType must be one of: ${WARD_TYPES.join(', ')}`,
  })
  roomType?: WardType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  floor?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  totalBeds?: number;

  @IsOptional()
  @IsEnum(ROOM_STATUSES, {
    message: `status must be one of: ${ROOM_STATUSES.join(', ')}`,
  })
  status?: RoomStatus;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  departmentName?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}

