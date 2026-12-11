import { IsOptional, IsString } from 'class-validator';

export class CollectLabSampleDto {
  @IsOptional()
  @IsString()
  sampleIdentifier?: string;

  @IsOptional()
  @IsString()
  specimenType?: string;

  @IsOptional()
  @IsString()
  sampleType?: string;

  @IsOptional()
  @IsString()
  collectorName?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  collectionNotes?: string;

  @IsOptional()
  @IsString()
  collectionTime?: string;

  @IsOptional()
  @IsString()
  collectedAt?: string;
}
