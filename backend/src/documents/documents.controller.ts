import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto';

/**
 * Controller managing patient documents, clinical attachments, and medical records.
 * Secured by JWT authentication and RBAC permissions for the 'documents' resource.
 */
@Controller('documents')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  /**
   * Lists documents filtered by patient ID, category, or search string.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param patientId - Optional filter by associated patient identifier
   * @param category - Optional document category filter (e.g. lab, radiology, prescription)
   * @param search - Optional title/filename search query
   * @returns Array of document metadata records
   */
  @Get()
  @RequirePermission('documents', 'VIEW')
  async listDocuments(
    @Req() req: any,
    @Query('patientId') patientId?: string,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.documentsService.listDocuments(req.user, {
      patientId,
      category,
      search,
    });
  }

  /**
   * Retrieves a document record and metadata by ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the document
   * @returns Document metadata entity
   */
  @Get(':id')
  @RequirePermission('documents', 'VIEW')
  async getDocumentById(@Req() req: any, @Param('id') id: string) {
    return this.documentsService.getDocumentById(req.user, id);
  }

  /**
   * Uploads and registers metadata for a new patient document.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Document creation payload (file metadata, patient reference, category)
   * @returns Created document entity
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('documents', 'CREATE')
  async createDocument(@Req() req: any, @Body() dto: CreateDocumentDto) {
    return this.documentsService.createDocument(req.user, dto);
  }

  /**
   * Deletes a document record and marks its storage asset for removal.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the document to delete
   * @returns Deletion confirmation status
   */
  @Delete(':id')
  @RequirePermission('documents', 'DELETE')
  async deleteDocument(@Req() req: any, @Param('id') id: string) {
    return this.documentsService.deleteDocument(req.user, id);
  }
}


