import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TransferPatientDto {
  @IsString()
  @IsNotEmpty({ message: 'newBedId is required' })
  newBedId!: string;

  @IsString()
  @IsOptional()
  newRoomId?: string;

  @IsString()
  @IsNotEmpty({ message: 'reason is required for patient transfer' })
  reason!: string;
}
