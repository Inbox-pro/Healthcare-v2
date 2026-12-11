import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AssignBedDto {
  @IsString()
  @IsNotEmpty({ message: 'bedId is required' })
  bedId!: string;

  @IsString()
  @IsOptional()
  roomId?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}
