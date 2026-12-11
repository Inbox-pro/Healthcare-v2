import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DocumentsService } from '../../backend/src/documents/documents.service';
import { CreateDocumentDto } from '../../backend/src/documents/dto';
import { parseDocumentSize, validateDocumentUrl } from '../../backend/src/documents/document-files';
import { createMockPrismaService } from '../test-mocks';

describe('DocumentsService', () => {
  let svc: DocumentsService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'Admin' };
  const patientUser = { id: 'u-p', role: 'patient', hospitalId: 'hosp-1', patientId: 'pat-1', patientCode: 'PAT-001' };
  const patient = { id: 'pat-1', customId: 'PAT-001', hospitalId: 'hosp-1', firstName: 'Jo', lastName: 'Doe' };
  const doc = (over: any = {}) => ({
    id: 'doc-1', hospitalId: 'hosp-1', patientId: 'pat-1', title: 'X-ray', documentType: 'Radiology',
    fileUrl: '/uploads/documents/a.pdf', fileSize: 1000, mimeType: 'application/pdf', ...over,
  });
  const body = { title: 'Scan', patientId: 'pat-1' };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new DocumentsService(prisma);
    jest.spyOn(svc as any, 'createAuditLog').mockResolvedValue(undefined);
    prisma.patient.findFirst.mockResolvedValue(patient);
    prisma.hospitalDocumentMeta.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'doc-new', ...data }));
  });

  describe('patient access', () => {
    it('a patient sees documents filtered by their patient record id', async () => {
      await svc.listDocuments(patientUser);
      expect(prisma.hospitalDocumentMeta.findMany.mock.calls[0][0].where).toMatchObject({
        hospitalId: 'hosp-1', patientId: 'pat-1',
      });
    });

    it('a patient can open their own document; a login without a patient link sees nothing', async () => {
      prisma.hospitalDocumentMeta.findFirst.mockResolvedValue(doc());
      await expect(svc.getDocumentById(patientUser, 'doc-1')).resolves.toMatchObject({ id: 'doc-1' });

      // Before: the user id ('pat-1' here) or patient code was used as the patient id.
      const unlinked = { id: 'pat-1', role: 'patient', hospitalId: 'hosp-1', patientCode: 'PAT-001' };
      await expect(svc.listDocuments(unlinked)).resolves.toEqual({ documents: [], total: 0 });
      await expect(svc.getDocumentById(unlinked, 'doc-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.createDocument(unlinked, body as any)).rejects.toThrow(/not linked/);
      expect(prisma.patient.findFirst).not.toHaveBeenCalled();
    });

    it('a patient cannot upload to another patient record', async () => {
      prisma.patient.findFirst.mockResolvedValue({ ...patient, id: 'pat-2' });
      await expect(svc.createDocument(patientUser, { ...body, patientId: 'pat-2' } as any)).rejects.toThrow(/their own/);
    });
  });

  describe('file metadata', () => {
    it.each([
      ['abc', /not a valid size/],
      ['... MB', /not a valid size/],
      ['1.2.3 MB', /not a valid size/],
      [Number.NaN, /finite/],
      [Number.POSITIVE_INFINITY, /finite/],
      [-5, /greater than 0/],
      ['16 MB', /15 MB/],
      [20 * 1024 * 1024, /15 MB/],
    ])('refuses fileSize %p', async (fileSize, msg) => {
      await expect(svc.createDocument(admin, { ...body, fileSize } as any)).rejects.toThrow(msg);
      expect(prisma.hospitalDocumentMeta.create).not.toHaveBeenCalled();
    });

    it('parses the UI size strings and byte counts', async () => {
      expect(parseDocumentSize('1.4 MB')).toBe(Math.round(1.4 * 1024 * 1024));
      expect(parseDocumentSize('850 KB')).toBe(850 * 1024);
      expect(parseDocumentSize(2048)).toBe(2048);
      expect(parseDocumentSize('2048')).toBe(2048);
      await svc.createDocument(admin, { ...body, fileSize: '1.4 MB', fileType: 'PNG' } as any);
      expect(prisma.hospitalDocumentMeta.create.mock.calls[0][0].data).toMatchObject({
        fileSize: Math.round(1.4 * 1024 * 1024),
        mimeType: 'image/png',
        fileUrl: expect.stringMatching(/^\/uploads\/documents\/[0-9a-f-]{36}\.png$/),
        hospitalId: 'hosp-1',
      });
    });

    it('refuses MIME types outside the allowlist', async () => {
      await expect(svc.createDocument(admin, { ...body, mimeType: 'text/html' } as any)).rejects.toThrow(BadRequestException);
      await expect(svc.createDocument(admin, { ...body, fileType: 'EXE' } as any)).rejects.toThrow(BadRequestException);
    });

    it.each([
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      '//evil.example/x.pdf',
      'https://evil.example/x.pdf',
      'http://storage.example/x.pdf',
      '/uploads/documents/../../etc/passwd',
      '/api/admin/export',
    ])('refuses fileUrl %p', async (fileUrl) => {
      process.env.DOCUMENT_STORAGE_HOSTS = 'storage.example';
      try {
        await expect(svc.createDocument(admin, { ...body, fileUrl } as any)).rejects.toThrow(BadRequestException);
      } finally {
        delete process.env.DOCUMENT_STORAGE_HOSTS;
      }
    });

    it('accepts upload paths and https on a configured storage host', () => {
      expect(validateDocumentUrl('/uploads/documents/scan-01.pdf')).toBe('/uploads/documents/scan-01.pdf');
      process.env.DOCUMENT_STORAGE_HOSTS = 'storage.example';
      try {
        expect(validateDocumentUrl('https://storage.example/a/b.pdf')).toBe('https://storage.example/a/b.pdf');
      } finally {
        delete process.env.DOCUMENT_STORAGE_HOSTS;
      }
    });

    it('an unsafe URL already stored is replaced by the download route when read', async () => {
      prisma.hospitalDocumentMeta.findFirst.mockResolvedValue(doc({ fileUrl: 'javascript:alert(1)' }));
      await expect(svc.getDocumentById(admin, 'doc-1')).resolves.toMatchObject({ fileUrl: '/api/documents/doc-1/download' });
    });
  });

  describe('hospital isolation fails closed', () => {
    it('staff without a hospital see nothing and cannot act', async () => {
      const n = { id: 'n', role: 'hospital_admin' };
      await expect(svc.listDocuments(n)).resolves.toEqual({ documents: [], total: 0 });
      prisma.hospitalDocumentMeta.findFirst.mockResolvedValue(doc());
      await expect(svc.getDocumentById(n, 'doc-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.deleteDocument(n, 'doc-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.createDocument(n, body as any)).rejects.toThrow(ForbiddenException);
    });

    it('documents and patients without a hospital are refused', async () => {
      prisma.hospitalDocumentMeta.findFirst.mockResolvedValue(doc({ hospitalId: null }));
      await expect(svc.getDocumentById(admin, 'doc-1')).rejects.toThrow(ForbiddenException);
      prisma.patient.findFirst.mockResolvedValue({ ...patient, hospitalId: null });
      await expect(svc.createDocument({ id: 's', role: 'super_admin' }, body as any)).rejects.toThrow(ForbiddenException);
    });

    it('the patient lookup is scoped to the caller hospital', async () => {
      await svc.createDocument(admin, body as any);
      expect(prisma.patient.findFirst.mock.calls[0][0].where.hospitalId).toBe('hosp-1');
    });
  });
});

describe('CreateDocumentDto', () => {
  const props = async (b: any) => (await validate(plainToInstance(CreateDocumentDto, b))).map((e) => e.property);

  it('validates mimeType, fileType and fileSize types', async () => {
    const base = { title: 't', patientId: 'p' };
    expect(await props({ ...base, fileSize: '1.4 MB', fileType: 'PDF', mimeType: 'application/pdf' })).toEqual([]);
    expect(await props({ ...base, fileSize: 1024 })).toEqual([]);
    expect(await props({ ...base, mimeType: 'text/html' })).toContain('mimeType');
    expect(await props({ ...base, fileType: 'EXE' })).toContain('fileType');
    expect(await props({ ...base, fileSize: { a: 1 } })).toContain('fileSize');
  });
});
