import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateImagingReportDto {
  @IsString()
  @IsNotEmpty({ message: 'imagingOrderId is required' })
  imagingOrderId!: string;

  @IsString()
  @IsOptional()
  testId?: string;

  @IsString()
  @IsOptional()
  testName?: string;

  @IsString()
  @IsOptional()
  modality?: string;

  @IsString()
  @IsOptional()
  bodyPart?: string;

  @IsString()
  @IsNotEmpty({ message: 'findings are required' })
  findings!: string;

  @IsString()
  @IsNotEmpty({ message: 'impression is required' })
  impression!: string;

  @IsString()
  @IsOptional()
  recommendations?: string;

  @IsBoolean()
  @IsOptional()
  criticalFinding?: boolean;

  @IsString()
  @IsOptional()
  dicomStudyInstanceUid?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Draft', 'Reported', 'Reviewed', 'Completed'], {
    message: 'status must be Draft, Reported, Reviewed, or Completed',
  })
  status?: string = 'Reported';
}
