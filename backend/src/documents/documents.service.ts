import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { recordModuleAuditLog } from '../common';
import { CreateDocumentDto } from './dto';
import {
  DOCUMENT_MIME_TYPES,
  parseDocumentSize,
  resolveDocumentMime,
  validateDocumentUrl,
} from './document-files';

const DEFAULT_DOCUMENTS = [
  {
    customId: 'DOC-FILE-01',
    title: 'Chest X-Ray Digital Scan Report',
    category: 'Radiology',
    fileSize: 4404019, // ~4.2 MB
    mimeType: 'application/pdf',
    notes: 'Posterior-anterior and lateral chest radiograph',
  },
  {
    customId: 'DOC-FILE-02',
    title: 'Comprehensive Blood Count & Lipid Panel',
    category: 'Lab Report',
    fileSize: 1153433, // ~1.1 MB
    mimeType: 'application/pdf',
    notes: 'Routine fasting metabolic and lipid panel results',
  },
  {
    customId: 'DOC-FILE-03',
    title: 'Government Health Insurance Card Copy',
    category: 'Insurance',
    fileSize: 870400, // ~850 KB
    mimeType: 'image/png',
    notes: 'Front and back scan of health insurance membership card',
  },
  {
    customId: 'DOC-FILE-04',
    title: 'Cardiology Discharge Summary & ECG Strip',
    category: 'Discharge Summary',
    fileSize: 2936012, // ~2.8 MB
    mimeType: 'application/pdf',
    notes: 'Inpatient cardiology recovery notes and 12-lead rhythm strip',
  },
];

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private resolveHospitalId(user: any): string | null {
    return user?.hospitalId || null;
  }

  /**
   * The patient record (patients.id) linked to a patient login, or null. Only the explicit
   * link counts: the old fallbacks returned the patient code or the user id, which never
   * match documents.patientId, and guessing by email could attach a login to another record.
   */
  private async getPatientIdForUser(user: any): Promise<string | null> {
    if (user?.role !== 'patient') return null;
    return user.patientId ? user.patientId.toString() : null;
  }

  /** Throws 400 with the helper's message when a document-files check fails. */
  private checked<T>(fn: () => T): T {
    try {
      return fn();
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Invalid document metadata');
    }
  }

  private async createAuditLog(user: any, action: string, details: string) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'Documents',
      details,
      userAgent: 'HMS Documents Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  /** Stored URLs from before validation existed are only returned if they pass it now. */
  private safeFileUrl(url: string | null | undefined, id: string): string {
    const fallback = `/api/documents/${id}/download`;
    if (!url) return fallback;
    try {
      return validateDocumentUrl(url);
    } catch {
      return fallback;
    }
  }

  private formatDocument(d: any, patientNameFallback?: string) {
    const id = d.id || d._id?.toString();
    const category = d.documentType || d.category || 'Medical Report';
    const patientName =
      (d.patient
        ? `${d.patient.firstName || ''} ${d.patient.lastName || ''}`.trim()
        : null) ||
      patientNameFallback ||
      d.patientName ||
      'Patient Record';

    let sizeStr = '1.0 MB';
    if (typeof d.fileSize === 'number') {
      if (d.fileSize > 1024 * 1024) {
        sizeStr = `${(d.fileSize / (1024 * 1024)).toFixed(1)} MB`;
      } else {
        sizeStr = `${Math.round(d.fileSize / 1024)} KB`;
      }
    } else if (typeof d.fileSize === 'string') {
      sizeStr = d.fileSize;
    }

    const mime = d.mimeType || 'application/pdf';
    const fileType = mime.includes('png')
      ? 'PNG'
      : mime.includes('jpeg') || mime.includes('jpg')
      ? 'JPG'
      : d.fileType || 'PDF';

    const uploadedAtStr =
      d.uploadedAt instanceof Date
        ? d.uploadedAt.toISOString().slice(0, 10)
        : typeof d.uploadedAt === 'string'
        ? d.uploadedAt.slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    return {
      id,
      customId: d.customId || null,
      title: d.title,
      category,
      documentType: category,
      patientId: d.patientId ? d.patientId.toString() : null,
      patientName,
      uploadedAt: uploadedAtStr,
      fileSize: sizeStr,
      fileType,
      mimeType: mime,
      fileUrl: this.safeFileUrl(d.fileUrl || d.storageUrl, id),
      uploadedBy: d.uploadedBy || 'Authorized Staff',
      notes: d.notes || null,
      hospitalId: d.hospitalId ? d.hospitalId.toString() : null,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    };
  }

  private async ensureDefaultDocuments(hospitalId: string | null) {
    if (process.env.SEED_DEMO_DATA !== 'true') return;
    // These records belong to a hospital, so there is nothing to seed without one.
    if (!hospitalId) return;
    // Demo documents are only ever seeded into a specific hospital.
    if (!hospitalId) return;
    try {
      const count = await this.prisma.hospitalDocumentMeta.count({
        where: hospitalId ? { hospitalId } : {},
      });
      if (count === 0) {
        let patient = await this.prisma.patient.findFirst({
          where: hospitalId ? { hospitalId } : {},
        });
        if (!patient) {
          patient = await this.prisma.patient.create({
            data: {
              customId: `PAT-DOC-${Date.now().toString().slice(-4)}`,
              hospitalId,
              firstName: 'Johnathan',
              lastName: 'Doe',
              email: `johnathan.doe.${Date.now()}@example.com`,
              phone: '+1-555-0155',
              dateOfBirth: '1985-03-22',
              age: 41,
              address: '100 Medical Center Blvd',
              emergencyContactName: 'Jane Doe',
              emergencyContactPhone: '+1-555-0156',
            },
          });
        }

        for (const item of DEFAULT_DOCUMENTS) {
          await this.prisma.hospitalDocumentMeta.create({
            data: {
              customId: `${item.customId}-${Date.now().toString().slice(-4)}`,
              hospitalId,
              patientId: patient.id,
              title: item.title,
              documentType: item.category,
              fileUrl: `/uploads/documents/${item.customId.toLowerCase()}.pdf`,
              fileSize: item.fileSize,
              mimeType: item.mimeType,
              uploadedBy: 'Clinical Records Unit',
              notes: item.notes,
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed default documents: ${err.message}`);
    }
  }

  async listDocuments(
    user: any,
    query?: { patientId?: string; category?: string; search?: string },
  ) {
    const hospitalId = this.resolveHospitalId(user);
    if (user?.role !== 'super_admin' && !hospitalId) {
      return { documents: [], total: 0 };
    }

    await this.ensureDefaultDocuments(hospitalId);

    const where: any = {};
    if (user?.role !== 'super_admin') {
      where.hospitalId = hospitalId;
    }

    // Enforce strict patient data isolation
    if (user?.role === 'patient') {
      const patientId = await this.getPatientIdForUser(user);
      if (patientId) {
        where.patientId = patientId;
      } else {
        return { documents: [], total: 0 };
      }
    } else if (query?.patientId) {
      where.patientId = query.patientId;
    }

    if (query?.category) {
      where.documentType = query.category;
    }

    if (query?.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { documentType: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const list = await this.prisma.hospitalDocumentMeta.findMany({
      where,
      include: { patient: true },
      orderBy: { uploadedAt: 'desc' },
    });

    return {
      documents: list.map((d) => this.formatDocument(d)),
      total: list.length,
    };
  }

  async getDocumentById(user: any, id: string) {
    const doc = await this.prisma.hospitalDocumentMeta.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: { patient: true },
    });

    if (!doc) {
      throw new NotFoundException(`Document '${id}' not found`);
    }

    if (user?.role !== 'super_admin') {
      const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
      if (!userHosp || !doc.hospitalId || doc.hospitalId !== userHosp) {
        throw new ForbiddenException(
          'Access denied to document outside your hospital tenant',
        );
      }
    }

    if (user?.role === 'patient') {
      const patientId = await this.getPatientIdForUser(user);
      if (!patientId || doc.patientId !== patientId) {
        throw new ForbiddenException(
          'Access denied: You may only view your own medical documents',
        );
      }
    }

    return this.formatDocument(doc);
  }

  async createDocument(user: any, dto: CreateDocumentDto) {
    let hospitalId = this.resolveHospitalId(user);
    if (user?.role !== 'super_admin') {
      if (!hospitalId) {
        throw new ForbiddenException('User does not have an assigned hospital ID');
      }
      if (dto.hospitalId && dto.hospitalId !== hospitalId) {
        throw new ForbiddenException(
          'Cannot create documents for another hospital tenant',
        );
      }
    } else if (dto.hospitalId) {
      hospitalId = dto.hospitalId;
    }

    // Patients may only upload to their own record; checked before any lookup.
    let ownPatientId: string | null = null;
    if (user?.role === 'patient') {
      ownPatientId = await this.getPatientIdForUser(user);
      if (!ownPatientId) {
        throw new ForbiddenException('Your login is not linked to a patient record');
      }
    }

    const patient = await this.prisma.patient.findFirst({
      where: {
        OR: [{ id: dto.patientId }, { customId: dto.patientId }],
        ...(user?.role !== 'super_admin' ? { hospitalId } : {}),
      },
    });

    if (!patient) {
      throw new NotFoundException(`Patient '${dto.patientId}' not found`);
    }

    // A Super Admin without a chosen hospital files the document in the patient's hospital.
    hospitalId = hospitalId || patient.hospitalId || null;
    if (!hospitalId || !patient.hospitalId || patient.hospitalId !== hospitalId) {
      throw new ForbiddenException(
        'Patient belongs to a different hospital facility',
      );
    }

    if (ownPatientId && patient.id !== ownPatientId) {
      throw new ForbiddenException(
        'Patients may only upload documents for their own medical record',
      );
    }

    const fileSize = this.checked(() => parseDocumentSize(dto.fileSize));
    const mimeType = this.checked(() => resolveDocumentMime(dto.mimeType, dto.fileType));
    const fileUrl = dto.fileUrl
      ? this.checked(() => validateDocumentUrl(dto.fileUrl as string))
      : `/uploads/documents/${randomUUID()}.${DOCUMENT_MIME_TYPES[mimeType]}`;

    const category = dto.documentType || dto.category || 'Medical Report';
    const patientFullName = `${patient.firstName || ''} ${patient.lastName || ''}`.trim();

    const created = await this.prisma.hospitalDocumentMeta.create({
      data: {
        hospitalId,
        patientId: patient.id,
        title: dto.title,
        documentType: category,
        fileUrl,
        fileSize,
        mimeType,
        uploadedBy: user?.name || user?.email || 'Authorized Uploader',
        notes: dto.notes || null,
      },
      include: { patient: true },
    });

    await this.createAuditLog(
      user,
      'DOCUMENT_UPLOADED',
      `Uploaded '${created.title}' (${category}) for patient ${patientFullName}`,
    );

    return this.formatDocument(created);
  }

  async deleteDocument(user: any, id: string) {
    const existing = await this.getDocumentById(user, id);

    await this.prisma.hospitalDocumentMeta.delete({
      where: { id: existing.id },
    });

    await this.createAuditLog(
      user,
      'DOCUMENT_DELETED',
      `Deleted document '${existing.title}' (${existing.category})`,
    );

    return {
      success: true,
      message: `Document '${existing.title}' deleted successfully`,
    };
  }
}

