import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { LAB_PRIORITIES } from '../lab-workflow';

export class LabOrderItemDto {
  @IsOptional()
  @IsString()
  testId?: string;

  @IsOptional()
  @IsString()
  testCustomId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Test name is required' })
  testName!: string;

  @IsOptional()
  @IsString()
  testCode?: string;

  @IsOptional()
  @IsString()
  specimenType?: string;

  /**
   * Ignored: the price always comes from the hospital's test catalogue. Kept so existing
   * clients that send it are not rejected.
   */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsString()
  instructions?: string;
}

export class CreateLabOrderDto {
  @IsString()
  @IsNotEmpty({ message: 'patientId is required' })
  patientId!: string;

  @IsOptional()
  @IsString()
  doctorId?: string;

  @IsOptional()
  @IsString()
  appointmentId?: string;

  @IsOptional()
  @IsString()
  consultationId?: string;

  @IsOptional()
  @IsString()
  testCategory?: string;

  @IsOptional()
  @IsString()
  testName?: string;

  @IsOptional()
  @IsString()
  testId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  testIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LabOrderItemDto)
  tests?: LabOrderItemDto[];

  @IsOptional()
  @IsIn(LAB_PRIORITIES as unknown as string[], { message: `priority must be one of: ${LAB_PRIORITIES.join(', ')}` })
  priority?: string = 'Routine';

  @IsOptional()
  @IsString()
  orderDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  clinicalNotes?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;
}
