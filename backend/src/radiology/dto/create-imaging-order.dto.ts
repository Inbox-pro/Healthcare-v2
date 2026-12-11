import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateImagingOrderTestItemDto {
  @IsString()
  @IsOptional()
  testId?: string;

  @IsString()
  @IsNotEmpty()
  testName!: string;

  @IsString()
  @IsOptional()
  testCode?: string;

  @IsString()
  @IsOptional()
  modality?: string;

  @IsString()
  @IsOptional()
  bodyPart?: string;

  /** Used only for a test outside the catalogue ordered by an administrator; catalogue tests always use the catalogue price. */
  @IsNumber()
  @Min(0, { message: 'price must not be negative' })
  @IsOptional()
  price?: number;

  @IsString()
  @IsOptional()
  preparationInstructions?: string;
}

export class CreateImagingOrderDto {
  @IsString()
  @IsNotEmpty()
  patientId!: string;

  @IsString()
  @IsOptional()
  doctorId?: string;

  @IsString()
  @IsOptional()
  appointmentId?: string;

  @IsString()
  @IsOptional()
  consultationId?: string;

  @IsString()
  @IsOptional()
  modality?: string;

  @IsString()
  @IsOptional()
  bodyPart?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateImagingOrderTestItemDto)
  @IsOptional()
  tests?: CreateImagingOrderTestItemDto[];

  @IsString()
  @IsOptional()
  @IsIn(['Routine', 'Urgent', 'STAT'], {
    message: 'priority must be Routine, Urgent, or STAT',
  })
  priority?: string = 'Routine';

  @IsString()
  @IsOptional()
  clinicalIndication?: string;

  @IsString()
  @IsOptional()
  clinicalNotes?: string;

  @IsString()
  @IsOptional()
  orderDate?: string;

  @IsString()
  @IsOptional()
  scheduledDate?: string;

  @IsString()
  @IsOptional()
  scheduledTime?: string;
}
