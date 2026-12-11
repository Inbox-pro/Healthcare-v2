import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { DOCUMENT_FILE_TYPES, DOCUMENT_MIME_TYPES } from '../document-files';

export class CreateDocumentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  documentType?: string;

  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsString()
  @IsOptional()
  patientName?: string;

  @IsString()
  @IsOptional()
  patientCustomId?: string;

  @IsString()
  @IsOptional()
  patientCode?: string;

  /** A file under /uploads/documents/, or https on a host in DOCUMENT_STORAGE_HOSTS (checked by the service). */
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  fileUrl?: string;

  /** Bytes, or a string like "1.4 MB" (parsed and range-checked by the service). */
  @IsOptional()
  @ValidateIf((_o, v) => typeof v !== 'number')
  @IsString({ message: 'fileSize must be a number of bytes or a string like "1.4 MB"' })
  @MaxLength(32)
  fileSize?: number | string;

  @IsOptional()
  @IsIn(Object.keys(DOCUMENT_MIME_TYPES), {
    message: `mimeType must be one of: ${Object.keys(DOCUMENT_MIME_TYPES).join(', ')}`,
  })
  mimeType?: string;

  @IsOptional()
  @IsIn([...Object.keys(DOCUMENT_FILE_TYPES), ...Object.keys(DOCUMENT_FILE_TYPES).map((t) => t.toLowerCase())], {
    message: `fileType must be one of: ${Object.keys(DOCUMENT_FILE_TYPES).join(', ')}`,
  })
  fileType?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  @IsOptional()
  hospitalId?: string;
}
