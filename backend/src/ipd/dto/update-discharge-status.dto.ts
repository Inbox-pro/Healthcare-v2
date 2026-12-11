import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateDischargeStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(['Approved', 'Finalized', 'Discharged'], {
    message: 'status must be Approved, Finalized, or Discharged',
  })
  status!: string;

  /** Stored in the summary's notes, attributed and dated. */
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  remarks?: string;
}
